import { randomInt, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createServer, type IncomingMessage } from 'node:http'
import { Server, type Socket } from 'socket.io'
import {
  clearedSessionCookie,
  createHostGate,
  GATED_PAGES,
  HOST_SOCKET_PATH,
  hostedConfigProblem,
  isSameOrigin,
  loginPage,
  publicUrlFromEnv,
  safeNextPage,
  sessionCookie,
} from './hosted.ts'
import {
  AVATARS,
  type AnswerResult,
  type BarChoice,
  type BarVoteResult,
  type BuyInBetResult,
  type AccusationReveal,
  type AccusationVerdict,
  type ArmBlackoutResult,
  type BallotResult,
  type BallotState,
  type DossierCover,
  type MoleJobView,
  type MoleReport,
  type StepKind,
  type BuzzerBuzzResult,
  type CrewId,
  type Dossier,
  type MoleHostEntry,
  type MoleReveal,
  type EmojiAnswerResult,
  type FocusBuzzResult,
  type EmojiGangTopicId,
  FINALE_STEPS,
  type FinaleStep,
  type NightTile,
  type JoinRequest,
  type JoinResult,
  type MostWantedRound,
  type Player,
  type PublicBarRound,
  type PublicEmojiGangClue,
  type PublicFocusRound,
  type PublicQuizQuestion,
  type PublicVicePriceRound,
  type AlibiAnswerResult,
  type CrowdBetCard,
  type RaidCard,
  type RaidTapResult,
  type CrowdBetChoice,
  type CrowdBetKind,
  type CrowdBetPlaceResult,
  type CrowdBetState,
  type IntroCard,
  type RoomState,
  type SideJobHostEntry,
  type SideJobReveal,
  type SafeCodeResult,
  type SwitchBagContent,
  type SwitchChoiceResult,
  type StreetScrambleRound,
  type TestSegmentId,
  type PublicViceFmRound,
  type VicePriceGuessResult,
} from '../src/types.ts'
import {
  accusedOf,
  availableSideJobTypes,
  computeBill,
  dueStep,
  drawContracts,
  drawSideJob,
  feedJobs,
  settleMole,
  verdictFor,
  type GameNames,
  type JobKind,
  type MoleRecord,
  type SecretJob,
  type SideJobNames,
} from './moles.ts'
import { pickFastestOpposing, recordBuzz } from './buzzOrder.ts'
import { createManual } from './manual/engine.ts'
import { pickLoadingTip } from './loadingTips.ts'
import { drawRaidGaps, pickCaught, pickFastest, qualifyingGaps, raidsPlanned } from './raids.ts'
import { formatMoney } from '../src/money.ts'
import type { BarOuPasBarRoundDefinition } from './barOuPasBarRounds.ts'
import type { EmojiGangClue } from './emojiGangTopics.ts'
import type { FocusRoundDefinition } from './focusRounds.ts'
import type { MostWantedRoundDefinition } from './mostWantedRounds.ts'
import type { SafeCrackerRound } from './safeCrackerRounds.ts'
import {
  deleteLocalMedia,
  getPublicShowSettings,
  getShowConfig,
  getUploadedMediaDirectory,
  listLocalMedia,
  listShowConfigBackups,
  resetShowConfig,
  restoreShowConfigBackup,
  saveShowConfig,
  uploadLocalMedia,
  type MiniGameKey,
  type SegmentId,
  type ShowConfig,
} from './showConfig.ts'
import type { StreetScrambleRoundDefinition } from './streetScrambleRounds.ts'
import type { ViceFmRoundDefinition } from './viceFmRounds.ts'
import type { VicePriceRoundDefinition } from './vicePriceRounds.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distDirectory = process.env.DIST_DIR ?? join(__dirname, '..', 'dist')
const port = Number(process.env.PORT ?? 4173)
const simulatorPort = Number(process.env.SIMULATOR_PORT ?? 4174)
const hostAddress = '127.0.0.1'
// Hosted mode (HOSTED=1): one listener on a host on the internet. The host console, the television,
// the admin and the test mode then sit behind HOST_PASSWORD, and the server refuses to start without it.
const hosted = process.env.HOSTED === '1'
const hostedProblem = hosted ? hostedConfigProblem(process.env.HOST_PASSWORD) : null
if (hostedProblem) {
  console.error(hostedProblem)
  process.exit(1)
}
const hostGate = hosted ? createHostGate(process.env.HOST_PASSWORD!) : null
const guestAddress = hosted ? '' : process.env.GUEST_HOST ?? findPrivateAddress()
let showConfig = getShowConfig()
let roomCode = (process.env.ROOM_CODE ?? showConfig.event.roomCode).toUpperCase()
// Hosted: the address comes from the host's own settings, or from the first sign-in when it gives none.
const hostedPublicUrl = hosted ? publicUrlFromEnv(process.env) : ''
const guestUrl = hosted ? (hostedPublicUrl ? `${hostedPublicUrl}/play` : '') : `http://${guestAddress}:${port}/play`
let quizQuestions = showConfig.games.quiz.questions
let emojiGangTopics = capEmojiTopics(showConfig.games.emoji.topics)
let streetScrambleRounds = capRounds('street', showConfig.games.street.rounds)
let vicePriceRounds = capRounds('price', showConfig.games.price.rounds)
let barOuPasBarRounds = capRounds('bar', showConfig.games.bar.rounds)
let mostWantedRounds = capRounds('wanted', showConfig.games.wanted.rounds)
let focusRounds = capRounds('focus', showConfig.games.focus.rounds)
let theHeistWords = showConfig.games.heist.words
let buyInDurationMs = showConfig.games.buyin.durationMs
let buyInStep = showConfig.games.buyin.step
let buyInMaxBet = showConfig.games.buyin.maxBet
let alibiScenariosList = showConfig.games.alibi.scenarios
let alibiTransitionMs = showConfig.games.alibi.transitionMs
let alibiPrepMs = showConfig.games.alibi.prepDurationMs
let alibiAnswerMs = showConfig.games.alibi.answerDurationMs
let dyeThemes = capRounds('dye', showConfig.games.dye.themes)
let dyeTransitionMs = showConfig.games.dye.transitionMs
let safeRounds = capRounds('safe', showConfig.games.safe.rounds)
let safeDurationMs = showConfig.games.safe.durationMs
let safeTransitionMs = showConfig.games.safe.transitionMs
let safeLockoutMs = showConfig.games.safe.lockoutMs
let theSwitchBluffDurationMs = showConfig.games.switch.bluffDurationMs
let theSwitchTransitionMs = showConfig.games.switch.transitionMs
let viceFmRounds = capRounds('fm', showConfig.games.fm.rounds)
let quizDurationMs = showConfig.games.quiz.durationMs
const quizTransitionMs = 1_800
let emojiGangDurationMs = showConfig.games.emoji.durationMs
let emojiGangTransitionMs = showConfig.games.emoji.transitionMs
let streetScrambleDurationMs = showConfig.games.street.durationMs
let streetScrambleTransitionMs = showConfig.games.street.transitionMs
let vicePriceDurationMs = showConfig.games.price.durationMs
let vicePriceTransitionMs = showConfig.games.price.transitionMs
let barOuPasBarDurationMs = showConfig.games.bar.durationMs
let barOuPasBarTransitionMs = showConfig.games.bar.transitionMs
let mostWantedDurationMs = showConfig.games.wanted.durationMs
let mostWantedTransitionMs = showConfig.games.wanted.transitionMs
let focusDurationMs = showConfig.games.focus.durationMs
let focusTransitionMs = showConfig.games.focus.transitionMs
let theHeistTransitionMs = showConfig.games.heist.transitionMs
let viceFmDurationMs = showConfig.games.fm.durationMs
let viceFmTransitionMs = showConfig.games.fm.transitionMs
// The host's TV volume for Vice FM, kept across songs and runs.
let fmVolume = 1

let firstEmojiTopic = emojiGangTopics.films!

const state: RoomState = {
  roomCode,
  roomOpen: true,
  showView: 'lobby',
  guestUrl,
  settings: getPublicShowSettings(),
  showFlow: {
    currentIndex: 0,
    currentSegment: showConfig.sequence[0]!,
    finished: false,
  },
  players: [],
  buzzer: createEmptyBuzzerState(),
  buzzOrder: [],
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
  streetScramble: createEmptyStreetScrambleState(),
  vicePrice: createEmptyVicePriceState(),
  barOuPasBar: createEmptyBarOuPasBarState(),
  mostWanted: createEmptyMostWantedState(),
  focus: createEmptyFocusState(),
  theHeist: createEmptyTheHeistState(),
  safeCracker: createEmptySafeCrackerState(),
  dyePack: createEmptyDyePackState(),
  alibi: createEmptyAlibiState(),
  buyIn: createEmptyBuyInState(),
  theSwitch: createEmptyTheSwitchState(),
  viceFm: createEmptyViceFmState(),
  finale: createEmptyFinaleState(),
  moles: { inPlay: false, reason: null, detail: null, report: null },
  sideJobs: { detail: null },
  step: null,
  leaders: { open: false, pink: null, cyan: null },
  crowdBet: createEmptyCrowdBet(),
  loading: { active: false, tip: null },
  intro: null,
  blackout: null,
  ledger: { dark: false },
  sound: { muted: !showConfig.sound.enabled, volume: showConfig.sound.volume },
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

type StoredVicePriceGuess = {
  guess: string
  guessCents: number
  responseMs: number
}

type StoredBarVote = {
  choice: BarChoice
  responseMs: number
}

const currentAnswers = new Map<string, StoredAnswer>()
const currentEmojiAnswers = new Map<string, StoredEmojiAnswer>()
const currentVicePriceGuesses = new Map<string, StoredVicePriceGuess>()
const currentBarVotes = new Map<string, StoredBarVote>()
// Vice FM buzzers: time left on the song's clock while a buzz is judged.
let fmRemainingMs = 0
let switchPairs: Array<{ insiderId: string; deciderId: string }> = []
// Safe Cracker secrets stay on the server until the reveal.
const safeDeals = new Map<string, string[]>()
let safeSecret: { round: SafeCrackerRound; holders: Record<CrewId, string[][]> } | null = null
const playerQuizStats = new Map<string, PlayerQuizStats>()
const resumeTokens = new Map<string, string>()
const playerSocketIds = new Map<string, Set<string>>()
let quizTimer: ReturnType<typeof setTimeout> | undefined
let emojiGangTimer: ReturnType<typeof setTimeout> | undefined
let streetScrambleTimer: ReturnType<typeof setTimeout> | undefined
let vicePriceTimer: ReturnType<typeof setTimeout> | undefined
let barOuPasBarTimer: ReturnType<typeof setTimeout> | undefined
let mostWantedTimer: ReturnType<typeof setTimeout> | undefined
let focusTimer: ReturnType<typeof setTimeout> | undefined
let theHeistTimer: ReturnType<typeof setTimeout> | undefined
let theSwitchTimer: ReturnType<typeof setTimeout> | undefined
let safeTimer: ReturnType<typeof setTimeout> | undefined
let dyeTimer: ReturnType<typeof setTimeout> | undefined
let alibiTimer: ReturnType<typeof setTimeout> | undefined
let buyInTimer: ReturnType<typeof setTimeout> | undefined
// Bets stay on the server until the payout.
let buyInBets: Record<CrewId, number | null> = { pink: null, cyan: null }
let buyInBaseline: Record<CrewId, number> | null = null
let buyInTarget: SegmentId | null = null
let alibiTeams: CrewId[] = []
// Test mode only: a crew of one is enough. Reset on every normal start.
let alibiMinCrew = 2
let alibiQuestions: string[] = []
let alibiUsedSuspects = new Set<string>()
// Suspect answers stay here until the host reveals the comparison.
const alibiAnswers = new Map<string, string>()
let dyeCursors: Record<CrewId, number> = { pink: 0, cyan: 0 }
let viceFmTimer: ReturnType<typeof setTimeout> | undefined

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

// Hosted: a socket must come from a page of this site, and a host socket must carry a signed-in
// session. Both are checked before the connection exists, so nothing is read from a stranger.
const hostedRequest = (needsSession: boolean) =>
  (request: IncomingMessage, callback: (error: string | null, success: boolean) => void) => {
    const fromThisSite = isSameOrigin(request.headers.origin, request.headers.host)
    callback(null, fromThisSite && (!needsSession || hostGate!.isSignedIn(request.headers.cookie)))
  }

// Hosted: both socket servers share the one listener, each on its own path. `destroyUpgrade: false`
// stops each from closing the other's connections.
const hostIo = new Server(hostServer, {
  ...socketOptions,
  maxHttpBufferSize: 36 * 1024 * 1024,
  ...(hosted ? { path: HOST_SOCKET_PATH, destroyUpgrade: false } : {}),
  allowRequest: hosted ? hostedRequest(true) : allowListedOrigin(allowedHostOrigins),
})
const playerSocketOptions = {
  ...socketOptions,
  ...(hosted ? { destroyUpgrade: false } : {}),
  allowRequest: hosted ? hostedRequest(false) : allowListedOrigin(allowedPlayerOrigins),
}
const guestIo = new Server(hosted ? hostServer : guestServer, playerSocketOptions)
const simulatorIo = new Server(simulatorServer, playerSocketOptions)
const playerIos = [guestIo, simulatorIo]

hostApp.disable('x-powered-by')
guestApp.disable('x-powered-by')

if (hosted) {
  setUpHostedPages()
} else {
guestApp.use((request, _response, next) => {
  console.log(`[guest] ${request.socket.remoteAddress ?? 'unknown'} ${request.method} ${request.path}`)
  next()
})
guestApp.get('/health', (_request, response) => {
  response.type('text').send('VICE CITY BABY: connexion locale OK')
})

hostApp.use('/most-wanted', express.static(getUploadedMediaDirectory('most-wanted')))
hostApp.use('/vice-price', express.static(getUploadedMediaDirectory('vice-price')))
hostApp.use('/vice-fm', express.static(getUploadedMediaDirectory('vice-fm')))
hostApp.use('/intros', express.static(getUploadedMediaDirectory('intros')))
hostApp.use(express.static(distDirectory, { index: false }))
// The host port has no player socket: a join from it never got an answer and the form stayed on
// « CRÉATION… ». The player page on this Mac lives on the simulator port, also loopback only.
hostApp.get('/play', (request, response) => {
  response.redirect(`http://${hostAddress}:${simulatorPort}/play${request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : ''}`)
})
hostApp.get('/{*path}', (_request, response) => {
  response.sendFile(join(distDirectory, 'index.html'))
})

guestApp.use('/assets', express.static(join(distDirectory, 'assets')))
// The backdrop pictures and the icon the player page asks for. Without them a phone got 404s and no backdrop.
guestApp.use('/world', express.static(join(distDirectory, 'world')))
guestApp.get('/favicon.svg', (_request, response) => response.sendFile(join(distDirectory, 'favicon.svg')))
guestApp.use('/most-wanted', express.static(getUploadedMediaDirectory('most-wanted')))
guestApp.use('/vice-price', express.static(getUploadedMediaDirectory('vice-price')))
guestApp.use('/vice-fm', express.static(getUploadedMediaDirectory('vice-fm')))
guestApp.use('/intros', express.static(getUploadedMediaDirectory('intros')))
guestApp.use('/most-wanted', express.static(join(distDirectory, 'most-wanted')))
guestApp.use('/vice-price', express.static(join(distDirectory, 'vice-price')))
guestApp.use('/vice-fm', express.static(join(distDirectory, 'vice-fm')))
guestApp.get('/', (_request, response) => response.redirect('/play'))
guestApp.get('/play', (_request, response) => {
  response.sendFile(join(distDirectory, 'index.html'))
})
guestApp.use((_request, response) => {
  response.status(404).type('text').send('Not found')
})
}

// Hosted mode: one site. Players get the player page and its files with no password. The host
// console, the television, the admin and the test mode ask for the password first.
function setUpHostedPages() {
  const gate = hostGate!
  // The page tells its scripts where the host socket is.
  const sendPage = (response: express.Response) => {
    const page = readFileSync(join(distDirectory, 'index.html'), 'utf8')
    response.type('html').send(page.replace('<head>', `<head>\n    <meta name="gn-host-io" content="${HOST_SOCKET_PATH}" />`))
  }
  // One proxy of the host stands in front: the visitor's address and https come from its headers.
  hostApp.set('trust proxy', 1)
  hostApp.use((_request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff')
    // The test mode shows the television in a frame: this site may frame itself, no other site may.
    response.setHeader('X-Frame-Options', 'SAMEORIGIN')
    response.setHeader('Content-Security-Policy', "frame-ancestors 'self'")
    response.setHeader('Referrer-Policy', 'no-referrer')
    next()
  })
  hostApp.get('/health', (_request, response) => {
    response.type('text').send('ok')
  })
  hostApp.use('/assets', express.static(join(distDirectory, 'assets')))
  hostApp.use('/world', express.static(join(distDirectory, 'world')))
  hostApp.get('/favicon.svg', (_request, response) => response.sendFile(join(distDirectory, 'favicon.svg')))
  for (const folder of ['most-wanted', 'vice-price', 'vice-fm', 'intros'] as const) {
    hostApp.use(`/${folder}`, express.static(getUploadedMediaDirectory(folder)))
    hostApp.use(`/${folder}`, express.static(join(distDirectory, folder)))
  }
  hostApp.get('/', (_request, response) => response.redirect('/play'))
  hostApp.get('/play', (_request, response) => sendPage(response))

  hostApp.get('/login', (request, response) => {
    const next = safeNextPage(request.query.next)
    if (gate.isSignedIn(request.headers.cookie)) {
      response.redirect(next)
      return
    }
    response.setHeader('Cache-Control', 'no-store')
    response.type('html').send(loginPage({ next }))
  })
  hostApp.post('/login', express.urlencoded({ extended: false, limit: '2kb' }), (request, response) => {
    const client = request.ip ?? 'unknown'
    const next = safeNextPage(request.body?.next)
    response.setHeader('Cache-Control', 'no-store')
    const token = gate.signIn(client, request.body?.password)
    if (!token) {
      const wait = gate.lockedFor(client)
      const error = wait > 0 ? `Trop d’essais. Réessaie dans ${wait} secondes.` : 'Mot de passe incorrect.'
      response.status(wait > 0 ? 429 : 401).type('html').send(loginPage({ next, error }))
      return
    }
    // The host has just proved who they are: their address is the one guests are sent to.
    if (!state.guestUrl) updateState({ guestUrl: `${request.protocol}://${request.get('host')}/play` })
    response.setHeader('Set-Cookie', sessionCookie(token))
    response.redirect(303, next)
  })
  hostApp.post('/logout', (request, response) => {
    gate.signOut(request.headers.cookie)
    response.setHeader('Set-Cookie', clearedSessionCookie())
    response.redirect(303, '/login')
  })
  // Tells a host page whether its session still stands (it does not after the server restarts).
  hostApp.get('/session', (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.status(gate.isSignedIn(request.headers.cookie) ? 204 : 401).end()
  })
  hostApp.get([...GATED_PAGES], (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    if (!gate.isSignedIn(request.headers.cookie)) {
      response.redirect(`/login?next=${encodeURIComponent(request.path)}`)
      return
    }
    sendPage(response)
  })
  hostApp.use((_request, response) => {
    response.status(404).type('text').send('Not found')
  })
}

hostIo.on('connection', (socket) => {
  const includeHeistSecret = socket.handshake.auth?.role === 'host'
  socket.emit('room:state', hostState(includeHeistSecret))

  if (socket.handshake.auth?.role === 'admin') {
    socket.emit('admin:config', structuredClone(showConfig))
    socket.on('admin:get-config', (acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      acknowledge({ ok: true, config: structuredClone(showConfig) })
    })
    socket.on('admin:get-media', (acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      acknowledge({ ok: true, media: listLocalMedia() })
    })
    socket.on('admin:upload-media', (request: unknown, acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      acknowledge(uploadLocalMedia(request))
    })
    socket.on('admin:delete-media', (path: unknown, acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      acknowledge(deleteLocalMedia(path))
    })
    socket.on('admin:get-history', (acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      acknowledge({ ok: true, backups: listShowConfigBackups() })
    })
    socket.on('admin:restore-config', (request: unknown, acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      if (!canEditShowConfiguration()) {
        acknowledge({ ok: false, errors: ['Réinitialise la soirée avant de restaurer une version.'] })
        return
      }
      if (!request || typeof request !== 'object') {
        acknowledge({ ok: false, errors: ['Demande invalide.'] })
        return
      }
      const payload = request as { backupId?: unknown; expectedRevision?: unknown }
      if (!Number.isInteger(payload.expectedRevision)) {
        acknowledge({ ok: false, errors: ['Révision invalide.'] })
        return
      }
      const result = restoreShowConfigBackup(payload.backupId, Number(payload.expectedRevision))
      if (!result.ok) {
        acknowledge(result)
        return
      }
      applyShowConfig(result.config)
      updateState()
      acknowledge({
        ok: true,
        config: structuredClone(showConfig),
        backups: listShowConfigBackups(),
      })
    })
    socket.on('admin:save-config', (request: unknown, acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      if (!canEditShowConfiguration()) {
        acknowledge({ ok: false, errors: ['Réinitialise la soirée avant de modifier la configuration.'] })
        return
      }
      if (!request || typeof request !== 'object') {
        acknowledge({ ok: false, errors: ['Demande invalide.'] })
        return
      }
      const payload = request as { config?: unknown; expectedRevision?: unknown }
      if (!Number.isInteger(payload.expectedRevision)) {
        acknowledge({ ok: false, errors: ['Révision invalide.'] })
        return
      }
      const result = saveShowConfig(payload.config, Number(payload.expectedRevision))
      if (!result.ok) {
        acknowledge(result)
        return
      }
      applyShowConfig(result.config)
      updateState()
      acknowledge({ ok: true, config: structuredClone(showConfig) })
    })
    socket.on('admin:reset-config', (expectedRevision: unknown, acknowledge: unknown) => {
      if (typeof acknowledge !== 'function' || !isTrustedAdminSocket(socket)) return
      if (!canEditShowConfiguration()) {
        acknowledge({ ok: false, errors: ['Réinitialise la soirée avant de modifier la configuration.'] })
        return
      }
      if (!Number.isInteger(expectedRevision)) {
        acknowledge({ ok: false, errors: ['Révision invalide.'] })
        return
      }
      const result = resetShowConfig(Number(expectedRevision))
      if (!result.ok) {
        acknowledge(result)
        return
      }
      applyShowConfig(result.config)
      updateState()
      acknowledge({ ok: true, config: structuredClone(showConfig) })
    })
  }

  socket.on('host:set-room-open', (roomOpen: unknown) => {
    if (
      typeof roomOpen !== 'boolean' ||
      state.buzzer.status !== 'idle' ||
      state.quiz.status !== 'idle' ||
      state.emojiGang.status !== 'idle' ||
      state.streetScramble.status !== 'idle' ||
      state.vicePrice.status !== 'idle' ||
      state.barOuPasBar.status !== 'idle' ||
      state.mostWanted.status !== 'idle' ||
      state.focus.status !== 'idle' ||
      state.theHeist.status !== 'idle' ||
      state.safeCracker.status !== 'idle' ||
      state.dyePack.status !== 'idle' ||
      state.alibi.status !== 'idle' ||
      buyInBusy() ||
      state.theSwitch.status !== 'idle' ||
      state.viceFm.status !== 'idle'
    ) return
    updateState({ roomOpen })
  })

  // Live TV sound. Values are checked here; anything else is ignored.
  socket.on('host:set-sound-muted', (muted: unknown) => {
    if (typeof muted !== 'boolean') return
    updateState({ sound: { ...state.sound, muted } })
  })
  socket.on('host:set-sound-volume', (volume: unknown) => {
    if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) return
    updateState({ sound: { ...state.sound, volume } })
  })

  socket.on('host:remove-player', (playerId: unknown) => {
    if (
      typeof playerId !== 'string' ||
      state.buzzer.status !== 'idle' ||
      state.quiz.status !== 'idle' ||
      state.emojiGang.status !== 'idle' ||
      state.streetScramble.status !== 'idle' ||
      state.vicePrice.status !== 'idle' ||
      state.barOuPasBar.status !== 'idle' ||
      state.mostWanted.status !== 'idle' ||
      state.focus.status !== 'idle' ||
      state.theHeist.status !== 'idle' ||
      state.safeCracker.status !== 'idle' ||
      state.dyePack.status !== 'idle' ||
      state.alibi.status !== 'idle' ||
      buyInBusy() ||
      state.theSwitch.status !== 'idle' ||
      state.viceFm.status !== 'idle'
    ) return
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (!player) return
    state.players = state.players.filter((candidate) => candidate.id !== playerId)
    currentAnswers.delete(playerId)
    currentEmojiAnswers.delete(playerId)
    currentVicePriceGuesses.delete(playerId)
    currentBarVotes.delete(playerId)
    safeDeals.delete(playerId)
    moleRegistry.delete(playerId)
    state.moles = { ...state.moles, inPlay: state.moles.inPlay && moleRegistry.size > 0 }
    playerQuizStats.delete(playerId)
    resumeTokens.delete(playerId)
    playerSocketIds.delete(playerId)
    updateState()
  })

  socket.on('host:buzzer-open', openBuzzer)
  socket.on('host:buzzer-wrong', resolveBuzzerWrong)
  socket.on('host:buzzer-correct', resolveBuzzerCorrect)
  socket.on('host:buzzer-close', closeBuzzer)
  socket.on('host:buzz-pass-opposing', passBuzzToOpposing)
  socket.on('host:quiz-start', closingIntro(startQuiz))
  socket.on('host:quiz-reveal', revealQuiz)
  socket.on('host:quiz-next', nextQuizQuestion)
  socket.on('host:quiz-show-leaderboard', showLeaderboard)
  socket.on('host:quiz-form-teams', formTeams)
  socket.on('host:leaders-settle', settleLeaders)
  socket.on('host:leader-set', setLeader)
  socket.on('host:quiz-reset', resetQuiz)
  socket.on('host:test-select-segment', (segment: unknown) => {
    if (!isTrustedTestSocket(socket)) return
    selectTestSegment(segment)
  })
  socket.on('host:emoji-start', closingIntro((topic: unknown) => startEmojiGang(topic)))
  socket.on('host:emoji-open-buzzer', openEmojiGangBuzzer)
  socket.on('host:emoji-award', () => resolveEmojiGangBuzz('award'))
  socket.on('host:emoji-deduct', () => resolveEmojiGangBuzz('deduct'))
  socket.on('host:emoji-retry', () => resolveEmojiGangBuzz('retry'))
  socket.on('host:emoji-reveal', revealEmojiGang)
  socket.on('host:emoji-next', nextEmojiGangClue)
  socket.on('host:emoji-scoreboard', showEmojiGangScoreboard)
  socket.on('host:emoji-finish', finishEmojiGang)
  socket.on('host:street-start', closingIntro(startStreetScramble))
  socket.on('host:street-correct', resolveStreetCorrect)
  socket.on('host:street-wrong', resolveStreetWrong)
  socket.on('host:street-reveal', revealStreetScramble)
  socket.on('host:street-next', nextStreetScrambleRound)
  socket.on('host:street-scoreboard', showStreetScrambleScoreboard)
  socket.on('host:street-finish', finishStreetScramble)
  socket.on('host:price-start', closingIntro(startVicePrice))
  socket.on('host:price-reveal', revealVicePrice)
  socket.on('host:price-next', nextVicePriceRound)
  socket.on('host:price-scoreboard', showVicePriceScoreboard)
  socket.on('host:price-finish', finishVicePrice)
  socket.on('host:bar-start', closingIntro(startBarOuPasBar))
  socket.on('host:bar-reveal', revealBarOuPasBar)
  socket.on('host:bar-next', nextBarOuPasBarRound)
  socket.on('host:bar-scoreboard', showBarOuPasBarScoreboard)
  socket.on('host:bar-finish', finishBarOuPasBar)
  socket.on('host:wanted-start', closingIntro(startMostWanted))
  socket.on('host:wanted-reveal', revealMostWanted)
  socket.on('host:wanted-correct', resolveMostWantedCorrect)
  socket.on('host:wanted-wrong', resolveMostWantedWrong)
  socket.on('host:wanted-next', nextMostWantedRound)
  socket.on('host:wanted-scoreboard', showMostWantedScoreboard)
  socket.on('host:wanted-finish', finishMostWanted)
  socket.on('host:focus-start', closingIntro(startFocus))
  socket.on('host:focus-correct', resolveFocusCorrect)
  socket.on('host:focus-wrong', resolveFocusWrong)
  socket.on('host:focus-reveal', revealFocus)
  socket.on('host:focus-next', nextFocusRound)
  socket.on('host:focus-scoreboard', showFocusScoreboard)
  socket.on('host:focus-finish', finishFocus)
  socket.on('host:heist-start', closingIntro(startTheHeist))
  socket.on('host:heist-start-turn', startTheHeistTurn)
  socket.on('host:heist-clue', giveTheHeistClue)
  socket.on('host:heist-correct', () => resolveTheHeistWord('correct'))
  socket.on('host:heist-wrong', () => resolveTheHeistWord('wrong'))
  socket.on('host:heist-foul', () => resolveTheHeistWord('foul'))
  // Old name kept for the current host console: a pass is a wrong answer.
  socket.on('host:heist-pass', () => resolveTheHeistWord('wrong'))
  socket.on('host:heist-end-turn', endTheHeistTurn)
  socket.on('host:heist-next', nextTheHeistTurn)
  socket.on('host:heist-finish', finishTheHeist)
  socket.on('host:safe-start', closingIntro(startSafeCracker))
  socket.on('host:safe-reveal', revealSafeCracker)
  socket.on('host:safe-next', nextSafeRound)
  socket.on('host:safe-scoreboard', showSafeScoreboard)
  socket.on('host:safe-finish', finishSafeCracker)
  socket.on('host:dye-start', closingIntro(startDyePack))
  socket.on('host:dye-launch', launchDyeBag)
  socket.on('host:dye-accept', acceptDyeAnswer)
  socket.on('host:dye-explode', explodeDyeBag)
  socket.on('host:dye-next', nextDyeRound)
  socket.on('host:dye-finish', finishDyePack)
  socket.on('host:alibi-start', closingIntro(() => startAlibi()))
  socket.on('host:test-alibi-start', () => {
    if (!isTrustedTestSocket(socket)) return
    closingIntro(() => startAlibi(true))()
  })
  socket.on('host:alibi-start-prep', startAlibiPrep)
  socket.on('host:alibi-end-prep', endAlibiPrep)
  socket.on('host:alibi-reveal', revealAlibiAnswers)
  socket.on('host:alibi-match', () => judgeAlibi(true))
  socket.on('host:alibi-mismatch', () => judgeAlibi(false))
  socket.on('host:alibi-next', nextAlibi)
  socket.on('host:alibi-finish', finishAlibi)
  socket.on('host:buyin-start', closingIntro(startBuyIn))
  socket.on('host:buyin-close', closeBuyInBetting)
  socket.on('host:buyin-continue', continueBuyIn)
  socket.on('host:buyin-dismiss', dismissBuyIn)
  socket.on('host:switch-start', closingIntro(startTheSwitch))
  socket.on('host:switch-start-bluff', startTheSwitchBluff)
  socket.on('host:switch-end-bluff', openTheSwitchDecision)
  socket.on('host:switch-decide', (choice: unknown) => resolveTheSwitchChoice(undefined, choice))
  socket.on('host:switch-next', nextTheSwitchRound)
  socket.on('host:switch-finish', finishTheSwitch)
  socket.on('host:fm-start', closingIntro(startViceFm))
  socket.on('host:fm-reveal', revealViceFm)
  socket.on('host:fm-correct', resolveFmCorrect)
  socket.on('host:fm-wrong', resolveFmWrong)
  socket.on('host:fm-next', nextViceFmRound)
  socket.on('host:fm-scoreboard', showViceFmScoreboard)
  socket.on('host:fm-finish', finishViceFm)
  socket.on('host:fm-play', () => setFmPlayback({ playing: true }))
  socket.on('host:fm-pause', () => setFmPlayback({ playing: false }))
  socket.on('host:fm-seek', (positionMs: unknown) => {
    if (typeof positionMs === 'number') setFmPlayback({ positionMs })
  })
  socket.on('host:fm-volume', setFmVolume)
  socket.on('host:finale-next', nextFinaleStep)
  socket.on('host:step-start', startStep)
  socket.on('host:step-open-vote', openStepVote)
  socket.on('host:step-close', sealStep)
  socket.on('host:step-continue', finishStep)
  socket.on('host:step-skip', skipStep)
  socket.on('host:raid-start', startRaidByHost)
  socket.on('host:intro-start', startIntro)
  socket.on('host:intro-next', nextIntroCard)
  socket.on('host:intro-skip', skipIntro)
  socket.on('host:manual-start', (acknowledge: unknown) => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    const result = manual.start()
    if (typeof acknowledge === 'function') acknowledge(result)
    updateState()
  })
  socket.on('host:manual-restart', () => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    manual.restart()
  })
  socket.on('host:manual-reset', () => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    manual.reset()
  })
  socket.on('host:manual-jump', (segment: unknown) => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    manual.jump(segment)
  })
  socket.on('host:manual-next', () => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    manual.next()
  })
  socket.on('host:manual-back', () => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    manual.back()
  })
  socket.on('host:manual-outcome', (id: unknown) => {
    if (!isTrustedTestSocket(socket)) return
    manualSocket = socket
    manual.outcome(id)
  })
  // Link for the phone preview: the page opens as one pretend player.
  socket.on('host:manual-phone', (playerId: unknown, acknowledge: unknown) => {
    if (!isTrustedTestSocket(socket) || typeof acknowledge !== 'function') return
    const token = typeof playerId === 'string' && manual.isManualId(playerId) ? resumeTokens.get(playerId) : undefined
    acknowledge(token ? { ok: true, playerId, resumeToken: token } : { ok: false })
  })
  socket.emit('manual:view', manual.view())
  socket.on('host:test-loading', () => {
    if (!isTrustedTestSocket(socket) || state.quiz.status !== 'teams' || state.showFlow.finished) return
    beginLoading()
    updateState()
  })
  socket.on('host:test-step', (kind: unknown) => {
    if (!isTrustedTestSocket(socket) || (kind !== 'vote' && kind !== 'accusation')) return
    startTestStep(kind)
  })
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
        socket.emit('player:dossier', dossierFor(joinedPlayerId))
        socket.emit('player:ballot', ballotStateFor(joinedPlayerId))
        socket.emit('player:crowd-bet', crowdBetCardFor(joinedPlayerId))
        socket.emit('player:raid', raidCardFor(joinedPlayerId))
        acknowledge({
          ok: true,
          playerId: joinedPlayerId,
          resumeToken,
          currentAnswer: getCurrentAnswer(joinedPlayerId),
          currentEmojiAnswer: getCurrentEmojiAnswer(joinedPlayerId),
          currentVicePriceGuess: getCurrentVicePriceGuess(joinedPlayerId),
          currentBarVote: getCurrentBarVote(joinedPlayerId),
          // The typed answer is gone; the field stays null until the phone stops reading it.
          currentMostWantedAnswer: null,
          currentHeistSecret: getCurrentHeistSecret(joinedPlayerId),
          currentSwitchBag: getCurrentSwitchBag(joinedPlayerId),
          currentSafeClues: getCurrentSafeClues(joinedPlayerId),
          currentBuyInBet: getCurrentBuyInBet(joinedPlayerId),
          currentViceFmAnswer: null,
          currentDossier: dossierFor(joinedPlayerId),
          currentBallot: ballotStateFor(joinedPlayerId),
          currentCrowdBet: crowdBetCardFor(joinedPlayerId),
          currentRaid: raidCardFor(joinedPlayerId),
          state: publicState(),
        })
      },
    )

    socket.on(
      'player:buzzer-buzz',
      (acknowledge: (result: BuzzerBuzzResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordBuzzer(joinedPlayerId))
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

    socket.on(
      'player:street-buzz',
      (acknowledge: (result: FocusBuzzResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordStreetBuzz(joinedPlayerId))
      },
    )

    socket.on(
      'player:price-guess',
      (guess: unknown, acknowledge: (result: VicePriceGuessResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordVicePriceGuess(joinedPlayerId, guess))
      },
    )

    socket.on(
      'player:bar-vote',
      (choice: unknown, acknowledge: (result: BarVoteResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordBarVote(joinedPlayerId, choice))
      },
    )

    socket.on(
      'player:wanted-buzz',
      (acknowledge: (result: FocusBuzzResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordMostWantedBuzz(joinedPlayerId))
      },
    )

    socket.on(
      'player:focus-buzz',
      (acknowledge: (result: FocusBuzzResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordFocusBuzz(joinedPlayerId))
      },
    )

    socket.on(
      'player:buyin-bet',
      (amount: unknown, acknowledge: (result: BuyInBetResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(placeBuyInBet(joinedPlayerId, amount))
      },
    )

    socket.on(
      'player:alibi-answer',
      (answer: unknown, acknowledge: (result: AlibiAnswerResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordAlibiAnswer(joinedPlayerId, answer))
      },
    )

    socket.on(
      'player:safe-code',
      (code: unknown, acknowledge: (result: SafeCodeResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordSafeCode(joinedPlayerId, code))
      },
    )

    socket.on(
      'player:switch-choice',
      (choice: unknown, acknowledge: (result: SwitchChoiceResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(resolveTheSwitchChoice(joinedPlayerId, choice))
      },
    )

    socket.on(
      'player:leader-vote',
      (targetId: unknown, acknowledge: (ok: boolean) => void) => {
        const ok = recordLeaderVote(joinedPlayerId, targetId)
        if (typeof acknowledge === 'function') acknowledge(ok)
      },
    )

    socket.on(
      'player:fm-buzz',
      (acknowledge: (result: FocusBuzzResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordFmBuzz(joinedPlayerId))
      },
    )

    socket.on(
      'player:crowd-bet',
      (choice: unknown, acknowledge: (result: CrowdBetPlaceResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(placeCrowdBet(joinedPlayerId, choice))
      },
    )

    socket.on(
      'player:raid-tap',
      (acknowledge: (result: RaidTapResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(recordRaidTouch(joinedPlayerId))
      },
    )

    socket.on(
      'player:ballot-cast',
      (target: unknown, acknowledge: (result: BallotResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(castBallot(joinedPlayerId, target))
      },
    )

    socket.on(
      'player:blackout-arm',
      (acknowledge: (result: ArmBlackoutResult) => void) => {
        if (typeof acknowledge !== 'function') return
        acknowledge(armBlackout(joinedPlayerId))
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

function createEmptyBuzzerState(): RoomState['buzzer'] {
  return {
    status: 'idle',
    context: null,
    runId: null,
    buzzedPlayerId: null,
    winnerPlayerId: null,
    lockedPlayerIds: [],
    points: showConfig.buzzer.points,
    pointsAwarded: 0,
  }
}

function canOpenBuzzer(): boolean {
  return state.quiz.status !== 'transition' &&
    state.quiz.status !== 'question' &&
    state.quiz.status !== 'reveal' &&
    state.emojiGang.status === 'idle' &&
    state.streetScramble.status === 'idle' &&
    state.vicePrice.status === 'idle' &&
    state.barOuPasBar.status === 'idle' &&
    state.mostWanted.status === 'idle' &&
    state.focus.status === 'idle' &&
    state.theHeist.status === 'idle' &&
    state.safeCracker.status === 'idle' &&
    state.dyePack.status === 'idle' &&
    state.alibi.status === 'idle' &&
    !buyInBusy() &&
    state.theSwitch.status === 'idle' &&
    state.viceFm.status === 'idle'
}

let buzzerOpenedAt = 0

function openBuzzer() {
  if (!canOpenBuzzer() || !state.players.some((player) => player.connected)) return
  state.buzzer = {
    ...createEmptyBuzzerState(),
    status: 'open',
    context: 'free',
    runId: randomUUID(),
  }
  state.buzzOrder = []
  buzzerOpenedAt = Date.now()
  updateState()
}

function recordBuzzer(playerId: string | undefined): BuzzerBuzzResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.connected) return { ok: false, error: 'Joueur inconnu.' }
  if (state.buzzer.status === 'buzzed' && state.buzzer.buzzedPlayerId !== player.id &&
    !state.buzzer.lockedPlayerIds.includes(player.id)) {
    // A later buzz is kept in the order while the first buzzer answers.
    noteBuzz(player.id, player.team)
    updateState()
    return { ok: true }
  }
  if (state.buzzer.status !== 'open') {
    return { ok: false, error: 'Le buzzer est fermé.' }
  }
  if (state.buzzer.lockedPlayerIds.includes(player.id)) {
    return { ok: false, error: 'Tu as déjà tenté cette question.' }
  }
  noteBuzz(player.id, player.team)
  recordBuzzTime(player.id, Date.now() - (state.buzzer.context === 'emoji' ? (state.emojiGang.startedAt ?? Date.now()) : buzzerOpenedAt))
  state.buzzer.status = 'buzzed'
  state.buzzer.buzzedPlayerId = player.id
  if (state.buzzer.context === 'emoji') clearEmojiGangTimer()
  updateState()
  return { ok: true }
}

function resolveBuzzerWrong() {
  if (state.buzzer.context !== 'free' ||
    state.buzzer.status !== 'buzzed' ||
    !state.buzzer.buzzedPlayerId) return
  const playerId = state.buzzer.buzzedPlayerId
  if (!state.buzzer.lockedPlayerIds.includes(playerId)) {
    state.buzzer.lockedPlayerIds = [...state.buzzer.lockedPlayerIds, playerId]
  }
  state.buzzer.buzzedPlayerId = null
  recordWrongBuzz(playerId)
  buzzerOpenedAt = Date.now()
  const eligiblePlayers = state.players.filter(
    (player) => player.connected && !state.buzzer.lockedPlayerIds.includes(player.id),
  )
  state.buzzer.status = eligiblePlayers.length > 0 ? 'open' : 'idle'
  if (eligiblePlayers.length === 0) state.buzzer.runId = null
  updateState()
}

function resolveBuzzerCorrect() {
  if (state.buzzer.context !== 'free' ||
    state.buzzer.status !== 'buzzed' ||
    !state.buzzer.buzzedPlayerId) return
  const player = state.players.find(
    (candidate) => candidate.id === state.buzzer.buzzedPlayerId,
  )
  if (!player) return
  const points = showConfig.buzzer.points
  if (player.team) creditPlayer(player, points)
  else player.quizScore += points
  feedSideJob('buzzer-right', player.id)
  state.buzzer.status = 'correct'
  state.buzzer.winnerPlayerId = player.id
  state.buzzer.pointsAwarded = points
  updateState()
}

function closeBuzzer() {
  if (state.buzzer.context !== 'free') return
  state.buzzer = createEmptyBuzzerState()
  state.buzzOrder = []
  updateState()
}

function noteBuzz(playerId: string, team: Player['team']) {
  state.buzzOrder = recordBuzz(state.buzzOrder, playerId, team, Date.now())
}

// Host tap: the fastest buzz from the other crew takes over the answer.
function passBuzzToOpposing() {
  const holder = state.buzzer.status === 'buzzed'
    ? state.buzzer
    : state.streetScramble.status === 'buzzed'
      ? state.streetScramble
      : state.focus.status === 'buzzed'
        ? state.focus
        : state.mostWanted.status === 'buzzed'
          ? state.mostWanted
          : state.viceFm.status === 'buzzed'
            ? state.viceFm
            : null
  const currentId = holder?.buzzedPlayerId
  if (!holder || !currentId) return
  const current = state.players.find((player) => player.id === currentId)
  if (!current?.team) return
  const offline = state.players.filter((player) => !player.connected).map((player) => player.id)
  const next = pickFastestOpposing(
    state.buzzOrder,
    current.team,
    [currentId, ...holder.lockedPlayerIds, ...offline],
  )
  if (!next) return
  holder.buzzedPlayerId = next.playerId
  updateState()
}

// Intros: story cards on the TV. Only the host moves them; nothing advances on a timer.
// An intro never starts or changes a game.
function startIntro(request: unknown) {
  if (typeof request !== 'object' || request === null) return
  const req = request as { kind?: unknown; key?: unknown }
  if ((req.kind !== 'chapter' && req.kind !== 'game') || typeof req.key !== 'string') return
  const intros = showConfig.intros
  const table: Record<string, IntroCard[]> = req.kind === 'chapter' ? intros.chapterIntros : intros.gameIntros
  const saved = Object.hasOwn(table, req.key) ? table[req.key] : undefined
  if (!saved || saved.length === 0) return
  // A mini game plays its title card and its first rule only.
  const game = req.kind === 'game' && Object.hasOwn(showConfig.games, req.key) ? showConfig.games[req.key as keyof typeof showConfig.games] : undefined
  const mini = game !== undefined && 'mini' in game && game.mini === true
  const cards = mini ? saved.filter((card, index) => index === 0 || card === saved.find((item) => item.kind === 'rule')) : saved
  updateState({ intro: { kind: req.kind, key: req.key, cardIndex: 0, totalCards: cards.length, cards: structuredClone(cards) } })
}

function nextIntroCard() {
  const intro = state.intro
  if (!intro) return
  if (intro.cardIndex + 1 >= intro.totalCards) updateState({ intro: null })
  else updateState({ intro: { ...intro, cardIndex: intro.cardIndex + 1 } })
}

function skipIntro() {
  if (state.intro) updateState({ intro: null })
}

// A game start closes an open intro first, so no game runs hidden behind it.
// A refused start (nothing sent) keeps the intro on the TV.
function closingIntro<A extends unknown[]>(start: (...args: A) => void) {
  return (...args: A) => {
    const intro = state.intro
    const sentBefore = stateSends
    state.intro = null
    start(...args)
    if (stateSends === sentBefore) state.intro = intro
  }
}

function startQuiz() {
  if (state.quiz.status === 'idle') resetNightStats()
  if (
    state.quiz.status !== 'idle' ||
    !canStartSegment('quiz') ||
    !hasConnectedPlayers()
  ) return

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
  prepareQuizQuestion(0)
}

function prepareQuizQuestion(index: number) {
  const question = quizQuestions[index]
  if (!question) return

  clearQuizTimer()
  currentAnswers.clear()
  state.quiz = {
    ...state.quiz,
    status: 'transition',
    questionIndex: index,
    question: null,
    startedAt: Date.now(),
    durationMs: quizTransitionMs,
    correctIndex: null,
    answerCount: 0,
    optionCounts: question.options.map(() => 0),
  }
  updateState()
  quizTimer = setTimeout(() => openQuizQuestion(index), quizTransitionMs)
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
    durationMs: quizDurationMs,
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
    const points = showConfig.games.quiz.scoring.base +
      Math.round(showConfig.games.quiz.scoring.speedBonus * remainingRatio)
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
  prepareQuizQuestion(nextIndex)
}

function showLeaderboard() {
  if (state.quiz.status !== 'reveal') return
  if (state.quiz.questionIndex !== quizQuestions.length - 1) return
  state.quiz.status = 'leaderboard'
  state.quiz.ranking = getRanking()
  state.quiz.startedAt = null
  updateState()
}

// Crew leaders. Votes stay on the server: the public state only holds the result.
const leaderVotes = new Map<string, string>()

function crewMembers(team: 'pink' | 'cyan') {
  return state.players.filter((player) => player.team === team)
}

function recordLeaderVote(voterId: string | undefined, targetId: unknown): boolean {
  if (!voterId || !state.leaders.open || typeof targetId !== 'string') return false
  const voter = state.players.find((player) => player.id === voterId)
  const target = state.players.find((player) => player.id === targetId)
  if (!voter?.team || !target || target.team !== voter.team) return false
  leaderVotes.set(voterId, targetId)
  const connected = state.players.filter((player) => player.connected && player.team)
  if (connected.every((player) => leaderVotes.has(player.id))) settleLeaders()
  else updateState()
  return true
}

// Most votes wins. A tie, or no vote, is picked at random among the top. A leader who left stays.
function settleLeaders() {
  if (!state.leaders.open) return
  for (const team of ['pink', 'cyan'] as const) {
    const members = crewMembers(team)
    if (members.length === 0) continue
    const counts = new Map<string, number>()
    for (const member of members) {
      const target = leaderVotes.get(member.id)
      if (target && members.some((candidate) => candidate.id === target)) counts.set(target, (counts.get(target) ?? 0) + 1)
    }
    const best = Math.max(0, ...counts.values())
    const top = best > 0 ? members.filter((member) => counts.get(member.id) === best) : members
    state.leaders[team] = top[Math.floor(Math.random() * top.length)].id
  }
  state.leaders.open = false
  leaderVotes.clear()
  updateState()
}

function setLeader(team: unknown, playerId: unknown) {
  if (team !== 'pink' && team !== 'cyan') return
  if (!state.players.some((player) => player.id === playerId && player.team === team)) return
  state.leaders[team] = playerId as string
  updateState()
}

function formTeams() {
  if (state.quiz.status !== 'leaderboard') return
  const ranking = getRanking()
  recordQuizTop(ranking[0])
  const splitIndex = Math.ceil(ranking.length / 2)
  const pinkTeam = new Set(ranking.slice(0, splitIndex))

  for (const player of state.players) {
    player.team = pinkTeam.has(player.id) ? 'pink' : 'cyan'
    player.quizScore = 0
    player.teamScore = 0
  }

  dealMoles()
  leaderVotes.clear()
  state.leaders = { open: true, pink: null, cyan: null }
  state.showView = 'teams'
  state.quiz.status = 'teams'
  advanceShowFlow('quiz')
  state.quiz.ranking = ranking
  state.quiz.question = null
  state.quiz.correctIndex = null
  state.quiz.answerCount = 0
  state.quiz.optionCounts = [0, 0, 0, 0]
  state.buzzer = createEmptyBuzzerState()
  state.emojiGang = createEmptyEmojiGangState()
  state.streetScramble = createEmptyStreetScrambleState()
  state.vicePrice = createEmptyVicePriceState()
  state.barOuPasBar = createEmptyBarOuPasBarState()
  state.mostWanted = createEmptyMostWantedState()
  state.focus = createEmptyFocusState()
  state.theHeist = createEmptyTheHeistState()
  state.safeCracker = createEmptySafeCrackerState()
  state.dyePack = createEmptyDyePackState()
  state.alibi = createEmptyAlibiState()
  state.buyIn = createEmptyBuyInState()
  state.theSwitch = createEmptyTheSwitchState()
  resetCrowdBet()
  clearLoading()
  clearRaidPlan()
  // The crews are formed: which gaps of the night get a raid.
  drawRaids()
  state.viceFm = createEmptyViceFmState()
  state.finale = createEmptyFinaleState()
  updateState()
}

function resetQuiz() {
  resetShowState('quiz')
}

function selectTestSegment(value: unknown) {
  if (typeof value !== 'string') return
  if (value === 'finale') {
    resetShowState('finale')
    return
  }
  const segment = showConfig.sequence.find((candidate) => candidate === value)
  if (!segment) return
  resetShowState(segment)
}

function resetShowState(target: TestSegmentId) {
  state.intro = null
  leaderVotes.clear()
  state.leaders = { open: false, pink: null, cyan: null }
  resetNightStats()
  const toFinale = target === 'finale'
  const segment: SegmentId = toFinale ? showConfig.sequence.at(-1)! : target
  clearQuizTimer()
  clearEmojiGangTimer()
  clearStreetScrambleTimer()
  clearVicePriceTimer()
  clearBarOuPasBarTimer()
  clearMostWantedTimer()
  clearFocusTimer()
  clearTheHeistTimer()
  clearTheSwitchTimer()
  switchPairs = []
  clearSafeTimer()
  safeDeals.clear()
  safeSecret = null
  clearDyeTimer()
  clearAlibiTimer()
  alibiAnswers.clear()
  alibiUsedSuspects = new Set()
  clearBuyInTimer()
  buyInBets = { pink: null, cyan: null }
  buyInBaseline = null
  buyInTarget = null
  clearViceFmTimer()
  currentAnswers.clear()
  currentEmojiAnswers.clear()
  currentVicePriceGuesses.clear()
  currentBarVotes.clear()
  playerQuizStats.clear()

  const testingGame = segment !== 'quiz' || toFinale
  state.players.forEach((player, index) => {
    player.quizScore = 0
    player.teamScore = 0
    player.team = testingGame ? (index % 2 === 0 ? 'pink' : 'cyan') : null
  })
  if (testingGame) dealMoles()

  const segmentIndex = showConfig.sequence.indexOf(segment)
  const emojiTopic = emojiTopicForSegment(segment)
  state.roomOpen = true
  state.showView = testingGame ? 'teams' : 'lobby'
  state.settings = getPublicShowSettings()
  state.showFlow = {
    currentIndex: Math.max(0, segmentIndex),
    currentSegment: segment,
    finished: toFinale,
  }
  state.quiz = {
    status: testingGame ? 'teams' : 'idle',
    runId: null,
    questionIndex: 0,
    totalQuestions: quizQuestions.length,
    question: null,
    startedAt: null,
    durationMs: quizDurationMs,
    correctIndex: null,
    answerCount: 0,
    optionCounts: [0, 0, 0, 0],
    ranking: testingGame ? state.players.map((player) => player.id) : [],
  }
  state.buzzer = createEmptyBuzzerState()
  state.emojiGang = createEmptyEmojiGangState([], emojiTopic ?? 'films')
  state.streetScramble = createEmptyStreetScrambleState()
  state.vicePrice = createEmptyVicePriceState()
  state.barOuPasBar = createEmptyBarOuPasBarState()
  state.mostWanted = createEmptyMostWantedState()
  state.focus = createEmptyFocusState()
  state.theHeist = createEmptyTheHeistState()
  state.safeCracker = createEmptySafeCrackerState()
  state.dyePack = createEmptyDyePackState()
  state.alibi = createEmptyAlibiState()
  state.buyIn = createEmptyBuyInState()
  state.theSwitch = createEmptyTheSwitchState()
  resetCrowdBet()
  clearLoading()
  clearRaidPlan()
  state.viceFm = createEmptyViceFmState()
  state.finale = toFinale ? createFinaleState('ready') : createEmptyFinaleState()
  if (toFinale) state.showView = 'teams'
  updateState()
  emitTheHeistSecret()
  emitTheSwitchBag()
  emitSafeClues()
}

function createEmptyEmojiGangState(
  playedTopics: EmojiGangTopicId[] = [],
  topicId: EmojiGangTopicId = 'films',
): RoomState['emojiGang'] {
  const topic = emojiGangTopics[topicId] ?? firstEmojiTopic
  return {
    status: 'idle',
    runId: null,
    topic: topic.id,
    topicLabel: topic.label,
    itemLabel: topic.itemLabel,
    itemsLabel: topic.itemsLabel,
    prompt: topic.prompt,
    placeholder: topic.placeholder,
    instruction: topic.instruction,
    tvPrompt: topic.tvPrompt,
    nextGame: nextSegmentLabel(`emoji-${topic.id}` as SegmentId),
    playedTopics,
    clueIndex: 0,
    totalClues: topic.clues.length,
    clue: null,
    startedAt: null,
    durationMs: emojiGangDurationMs,
    awardPoints: showConfig.games.emoji.scoring.award,
    deductPoints: showConfig.games.emoji.scoring.deduct,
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
  const teamsReady = connectedPlayersHaveTeams()
  const playedTopics = state.emojiGang.playedTopics
  const segmentId = `emoji-${topicId}` as SegmentId
  if (
    !topic ||
    !teamsReady ||
    !canStartSegment(segmentId) ||
    playedTopics.includes(topic.id)
  ) return

  const preservedPlayedTopics = [...playedTopics]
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
    nextGame: nextSegmentLabel(`emoji-${topic.id}` as SegmentId),
    playedTopics: preservedPlayedTopics,
    clueIndex: 0,
    totalClues: topic.clues.length,
    clue: null,
    startedAt: Date.now(),
    durationMs: emojiGangTransitionMs,
    awardPoints: showConfig.games.emoji.scoring.award,
    deductPoints: showConfig.games.emoji.scoring.deduct,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  }
  if (isMini('emoji')) {
    openEmojiGangClue(0)
    return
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
  state.buzzer = createEmptyBuzzerState()
  state.emojiGang = {
    ...state.emojiGang,
    status: 'clue',
    clueIndex: index,
    clue: toPublicEmojiGangClue(clue),
    startedAt: null,
    durationMs: emojiGangDurationMs,
    awardPoints: showConfig.games.emoji.scoring.award,
    deductPoints: showConfig.games.emoji.scoring.deduct,
    answerCount: 0,
    revealedAnswer: null,
    results: [],
  }
  updateState()
}

function openEmojiGangBuzzer() {
  if (state.emojiGang.status !== 'clue' || !state.emojiGang.clue) return
  if (state.buzzer.status !== 'idle') return
  state.buzzer = {
    ...createEmptyBuzzerState(),
    status: 'open',
    context: 'emoji',
    runId: randomUUID(),
  }
  state.buzzOrder = []
  state.emojiGang.startedAt = Date.now()
  updateState()
  emojiGangTimer = setTimeout(revealEmojiGang, emojiGangDurationMs)
}

function recordEmojiGangAnswer(
  _playerId: string | undefined,
  _rawAnswer: unknown,
): EmojiAnswerResult {
  return { ok: false, error: 'Utilise le buzzer pour répondre.' }
}

function resolveEmojiGangBuzz(action: 'award' | 'deduct' | 'retry') {
  if (state.emojiGang.status !== 'clue' ||
    state.buzzer.context !== 'emoji' ||
    state.buzzer.status !== 'buzzed' ||
    !state.buzzer.buzzedPlayerId) return
  const player = state.players.find(
    (candidate) => candidate.id === state.buzzer.buzzedPlayerId,
  )
  if (!player?.team) return

  if (action === 'award') {
    const points = showConfig.games.emoji.scoring.award
    creditPlayer(player, points)
    feedSideJob('buzzer-right', player.id)
    state.emojiGang.results = [
      ...state.emojiGang.results,
      { playerId: player.id, points },
    ]
    state.emojiGang.answerCount += 1
    revealEmojiGang()
    return
  }

  if (action === 'deduct') {
    const points = showConfig.games.emoji.scoring.deduct
    creditPlayer(player, -points)
    recordWrongBuzz(player.id)
    state.emojiGang.results = [
      ...state.emojiGang.results,
      { playerId: player.id, points: -points },
    ]
  }
  if (!state.buzzer.lockedPlayerIds.includes(player.id)) {
    state.buzzer.lockedPlayerIds = [...state.buzzer.lockedPlayerIds, player.id]
  }
  state.emojiGang.answerCount = state.buzzer.lockedPlayerIds.length
  const eligiblePlayers = state.players.filter(
    (candidate) => candidate.connected &&
      !state.buzzer.lockedPlayerIds.includes(candidate.id),
  )
  if (eligiblePlayers.length === 0) {
    revealEmojiGang()
    return
  }
  clearEmojiGangTimer()
  state.buzzer.status = 'open'
  state.buzzer.buzzedPlayerId = null
  state.emojiGang.startedAt = Date.now()
  updateState()
  emojiGangTimer = setTimeout(revealEmojiGang, emojiGangDurationMs)
}

function revealEmojiGang() {
  if (state.emojiGang.status !== 'clue') return
  const topic = emojiGangTopics[state.emojiGang.topic]
  const clue = topic?.clues[state.emojiGang.clueIndex]
  if (!clue) return

  clearEmojiGangTimer()
  state.buzzer = createEmptyBuzzerState()
  state.emojiGang.status = 'reveal'
  state.emojiGang.startedAt = null
  state.emojiGang.revealedAnswer = clue.answer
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
    isMini('emoji') ||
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
  const miniEnd = isMini('emoji') &&
    state.emojiGang.status === 'reveal' &&
    state.emojiGang.clueIndex === state.emojiGang.totalClues - 1
  if (state.emojiGang.status !== 'scoreboard' && !miniEnd) return
  const playedTopics = [...state.emojiGang.playedTopics]
  const completedTopic = state.emojiGang.topic
  if (!playedTopics.includes(completedTopic)) playedTopics.push(completedTopic)
  state.emojiGang = createEmptyEmojiGangState(playedTopics, completedTopic)
  advanceShowFlow(`emoji-${completedTopic}` as SegmentId)
  state.showView = 'teams'
  updateState()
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
    emojis: clue.emojis,
  }
}

function isMini(key: MiniGameKey): boolean {
  return showConfig.games[key].mini
}

// A mini event only plays its first N rounds, never more than the content it has.
function capRounds<T>(key: MiniGameKey, items: T[]): T[] {
  const game = showConfig.games[key]
  return game.mini ? items.slice(0, Math.max(1, game.miniRounds)) : items
}

function capEmojiTopics(topics: ShowConfig['games']['emoji']['topics']): ShowConfig['games']['emoji']['topics'] {
  if (!showConfig.games.emoji.mini) return topics
  const capped = { ...topics }
  for (const id of Object.keys(capped) as Array<keyof typeof capped>) {
    const topic = capped[id]
    if (topic) capped[id] = { ...topic, clues: capRounds('emoji', topic.clues) }
  }
  return capped
}

function canStartSegment(segmentId: SegmentId): boolean {
  return state.buzzer.status === 'idle' &&
    state.buyIn.status !== 'payout' &&
    state.step === null &&
    !state.showFlow.finished &&
    state.showFlow.currentSegment === segmentId
}

function hasConnectedPlayers(): boolean {
  return state.players.some((player) => player.connected)
}

function connectedPlayersHaveTeams(): boolean {
  const connectedPlayers = state.players.filter((player) => player.connected)
  return connectedPlayers.length > 0 && connectedPlayers.every((player) => player.team)
}

function everyConnectedPlayer(check: (player: Player) => boolean): boolean {
  const connectedPlayers = state.players.filter((player) => player.connected)
  return connectedPlayers.length > 0 && connectedPlayers.every(check)
}

function advanceShowFlow(completedSegment: SegmentId) {
  if (state.showFlow.currentSegment !== completedSegment) return
  state.blackout = null
  state.intro = null
  // Bets on this game are settled before anything else reads the scores.
  if (completedSegment === buyInTarget) settleBuyIn()
  const nextIndex = state.showFlow.currentIndex + 1
  const nextSegment = showConfig.sequence[nextIndex]
  // A suspicion vote or the final accusation may be due in this gap. The Buy-In payout, if any, shows first.
  const dueKind = dueStep(completedSegment, nextSegment, {
    sequence: showConfig.sequence,
    accusationBefore: showConfig.moles.accusationBefore,
    voteAfter: showConfig.moles.voteAfter,
  }, state.moles.inPlay)
  state.step = dueKind ? dossierStepFor(dueKind) : null
  if (!dueKind && nextSegment && raidGapsDrawn.has(completedSegment)) beginRaid()
  // The gap after any game but the quiz shows the loading screen with one tip. The gap after the quiz keeps the crews.
  if (nextSegment && completedSegment !== 'quiz') beginLoading()
  else clearLoading()
  if (!nextSegment) {
    // The last segment is done: the show moves on to the final verdict.
    state.showFlow = { ...state.showFlow, finished: true }
    state.finale = createFinaleState('ready')
    state.showView = 'teams'
    return
  }
  state.showFlow = {
    currentIndex: nextIndex,
    currentSegment: nextSegment,
    finished: false,
  }
  const emojiTopic = emojiTopicForSegment(nextSegment)
  if (emojiTopic) {
    state.emojiGang = createEmptyEmojiGangState(
      [...state.emojiGang.playedTopics],
      emojiTopic,
    )
  }
}

// ---------------------------------------------------------------------------------------------
// Loading screens. One tip per gap, picked here so every screen shows the same one.
// ---------------------------------------------------------------------------------------------

const usedTips = new Set<string>()

function pickTip(): string | null {
  const names = state.players.filter((player) => player.connected && player.team).map((player) => player.nickname)
  return pickLoadingTip(showConfig.loading.tips, usedTips, names)
}

function beginLoading() {
  state.loading = showConfig.loading.enabled ? { active: true, tip: pickTip() } : { active: false, tip: null }
}

function clearLoading() {
  state.loading = { active: false, tip: null }
}

function emojiTopicForSegment(segmentId: SegmentId): EmojiGangTopicId | null {
  switch (segmentId) {
    case 'emoji-films': return 'films'
    case 'emoji-places': return 'places'
    case 'emoji-people': return 'people'
    case 'emoji-songs': return 'songs'
    default: return null
  }
}

function nextSegmentLabel(segmentId: SegmentId): string {
  const index = showConfig.sequence.indexOf(segmentId)
  const next = showConfig.sequence[index + 1]
  return next ? segmentLabel(next) : 'le verdict final'
}

function segmentLabel(segmentId: SegmentId): string {
  switch (segmentId) {
    case 'quiz': return showConfig.games.quiz.name
    case 'emoji-films': return `${showConfig.games.emoji.name} · ${emojiGangTopics.films!.label}`
    case 'street': return showConfig.games.street.name
    case 'emoji-places': return `${showConfig.games.emoji.name} · ${emojiGangTopics.places!.label}`
    case 'price': return showConfig.games.price.name
    case 'bar': return showConfig.games.bar.name
    case 'emoji-people': return `${showConfig.games.emoji.name} · ${emojiGangTopics.people!.label}`
    case 'wanted': return showConfig.games.wanted.name
    case 'focus': return showConfig.games.focus.name
    case 'emoji-songs': return `${showConfig.games.emoji.name} · ${emojiGangTopics.songs!.label}`
    case 'heist': return showConfig.games.heist.name
    case 'safe': return showConfig.games.safe.name
    case 'dye': return showConfig.games.dye.name
    case 'alibi': return showConfig.games.alibi.name
    case 'buyin': return showConfig.games.buyin.name
    case 'switch': return showConfig.games.switch.name
    case 'fm': return showConfig.games.fm.name
  }
}

function isEmojiGangTopicId(value: unknown): value is EmojiGangTopicId {
  return typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(emojiGangTopics, value)
}

function clearEmojiGangTimer() {
  if (emojiGangTimer) clearTimeout(emojiGangTimer)
  emojiGangTimer = undefined
}

function createEmptyStreetScrambleState(completed = false): RoomState['streetScramble'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('street'),
    roundIndex: 0,
    totalRounds: streetScrambleRounds.length,
    round: null,
    startedAt: null,
    durationMs: streetScrambleDurationMs,
    totalDurationMs: streetScrambleDurationMs,
    remainingMs: streetScrambleDurationMs,
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    expectedAnswer: null,
    revealedAnswer: null,
    pointsAwarded: 0,
  }
}

function startStreetScramble() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('street') ||
    state.streetScramble.status !== 'idle' ||
    state.streetScramble.completed ||
    !teamsReady
  ) return

  clearStreetScrambleTimer()
  state.showView = 'game'
  state.streetScramble = {
    ...createEmptyStreetScrambleState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: streetScrambleTransitionMs,
    remainingMs: streetScrambleTransitionMs,
  }
  if (isMini('street')) {
    openStreetScrambleRound(0)
    return
  }
  updateState()
  streetScrambleTimer = setTimeout(
    () => openStreetScrambleRound(0),
    streetScrambleTransitionMs,
  )
}

// The word appears and the clock starts with the buzzers live.
function openStreetScrambleRound(index: number) {
  const round = streetScrambleRounds[index]
  if (!round) return

  clearStreetScrambleTimer()
  state.streetScramble = {
    ...state.streetScramble,
    status: 'round',
    roundIndex: index,
    round: toPublicStreetScrambleRound(round),
    startedAt: Date.now(),
    durationMs: streetScrambleDurationMs,
    totalDurationMs: streetScrambleDurationMs,
    remainingMs: streetScrambleDurationMs,
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    expectedAnswer: round.answer,
    revealedAnswer: null,
    pointsAwarded: 0,
  }
  state.buzzOrder = []
  updateState()
  streetScrambleTimer = setTimeout(revealStreetScramble, streetScrambleDurationMs)
}

function recordStreetBuzz(playerId: string | undefined): FocusBuzzResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.team) return { ok: false, error: 'Joueur inconnu.' }
  if (state.streetScramble.status === 'buzzed' &&
    state.streetScramble.buzzedPlayerId !== player.id &&
    !state.streetScramble.lockedPlayerIds.includes(player.id)) {
    noteBuzz(player.id, player.team)
    updateState()
    return { ok: true }
  }
  if (state.streetScramble.status !== 'round' || !state.streetScramble.startedAt) {
    return { ok: false, error: 'Le buzzer est fermé.' }
  }
  if (state.streetScramble.lockedPlayerIds.includes(player.id)) {
    return { ok: false, error: 'Tu as déjà tenté ce mot.' }
  }
  const elapsedMs = Date.now() - state.streetScramble.startedAt
  const remainingMs = Math.max(0, state.streetScramble.durationMs - elapsedMs)
  if (remainingMs <= 0) {
    revealStreetScramble()
    return { ok: false, error: 'Le temps est écoulé.' }
  }
  noteBuzz(player.id, player.team)
  recordBuzzTime(player.id, elapsedMs)
  clearStreetScrambleTimer()
  state.streetScramble.status = 'buzzed'
  state.streetScramble.startedAt = null
  state.streetScramble.remainingMs = remainingMs
  state.streetScramble.buzzedPlayerId = player.id
  updateState()
  return { ok: true }
}

function resolveStreetCorrect() {
  if (state.streetScramble.status !== 'buzzed' || !state.streetScramble.buzzedPlayerId) return
  const round = streetScrambleRounds[state.streetScramble.roundIndex]
  const player = state.players.find(
    (candidate) => candidate.id === state.streetScramble.buzzedPlayerId,
  )
  if (!round || !player?.team) return
  const remainingRatio = state.streetScramble.totalDurationMs
    ? state.streetScramble.remainingMs / state.streetScramble.totalDurationMs
    : 0
  const points = showConfig.games.street.scoring.base +
    Math.round(showConfig.games.street.scoring.speedBonus * remainingRatio)
  creditPlayer(player, points)
  feedSideJob('buzzer-right', player.id)
  state.streetScramble.status = 'reveal'
  state.streetScramble.startedAt = null
  state.streetScramble.correctPlayerId = player.id
  state.streetScramble.revealedAnswer = round.answer
  state.streetScramble.pointsAwarded = points
  updateState()
}

function resolveStreetWrong() {
  if (state.streetScramble.status !== 'buzzed' || !state.streetScramble.buzzedPlayerId) return
  const wrongPlayerId = state.streetScramble.buzzedPlayerId
  if (!state.streetScramble.lockedPlayerIds.includes(wrongPlayerId)) {
    state.streetScramble.lockedPlayerIds = [...state.streetScramble.lockedPlayerIds, wrongPlayerId]
  }
  recordWrongBuzz(wrongPlayerId)
  const everyoneLocked = state.players
    .filter((player) => player.connected && player.team)
    .every((player) => state.streetScramble.lockedPlayerIds.includes(player.id))
  if (everyoneLocked) {
    revealStreetScramble()
    return
  }
  state.streetScramble.status = 'round'
  state.streetScramble.startedAt = Date.now()
  state.streetScramble.durationMs = state.streetScramble.remainingMs
  state.streetScramble.buzzedPlayerId = null
  updateState()
  streetScrambleTimer = setTimeout(revealStreetScramble, state.streetScramble.remainingMs)
}

function revealStreetScramble() {
  if (state.streetScramble.status !== 'round' && state.streetScramble.status !== 'buzzed') return
  const round = streetScrambleRounds[state.streetScramble.roundIndex]
  if (!round) return

  clearStreetScrambleTimer()
  state.streetScramble.status = 'reveal'
  state.streetScramble.startedAt = null
  state.streetScramble.buzzedPlayerId = null
  state.streetScramble.revealedAnswer = round.answer
  state.streetScramble.pointsAwarded = 0
  updateState()
}

function nextStreetScrambleRound() {
  if (state.streetScramble.status !== 'reveal') return
  const nextIndex = state.streetScramble.roundIndex + 1
  if (nextIndex >= state.streetScramble.totalRounds) {
    showStreetScrambleScoreboard()
    return
  }
  openStreetScrambleRound(nextIndex)
}

function showStreetScrambleScoreboard() {
  if (
    isMini('street') ||
    state.streetScramble.status !== 'reveal' ||
    state.streetScramble.roundIndex !== state.streetScramble.totalRounds - 1
  ) return
  state.streetScramble.status = 'scoreboard'
  state.streetScramble.round = null
  state.streetScramble.startedAt = null
  updateState()
}

function finishStreetScramble() {
  const miniEnd = isMini('street') &&
    state.streetScramble.status === 'reveal' &&
    state.streetScramble.roundIndex === state.streetScramble.totalRounds - 1
  if (state.streetScramble.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('street')
  state.streetScramble = createEmptyStreetScrambleState(true)
  state.showView = 'teams'
  updateState()
}

function toPublicStreetScrambleRound(
  round: StreetScrambleRoundDefinition,
): StreetScrambleRound {
  return {
    id: round.publicId,
    scrambled: round.scrambled,
  }
}

function clearStreetScrambleTimer() {
  if (streetScrambleTimer) clearTimeout(streetScrambleTimer)
  streetScrambleTimer = undefined
}

function createEmptyVicePriceState(completed = false): RoomState['vicePrice'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('price'),
    roundIndex: 0,
    totalRounds: vicePriceRounds.length,
    round: null,
    startedAt: null,
    durationMs: vicePriceDurationMs,
    answerCount: 0,
    revealedPriceCents: null,
    results: [],
  }
}

function startVicePrice() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('price') ||
    state.vicePrice.status !== 'idle' ||
    state.vicePrice.completed ||
    !teamsReady
  ) return

  clearVicePriceTimer()
  currentVicePriceGuesses.clear()
  state.showView = 'game'
  state.vicePrice = {
    status: 'transition',
    runId: randomUUID(),
    completed: false,
    nextGame: nextSegmentLabel('price'),
    roundIndex: 0,
    totalRounds: vicePriceRounds.length,
    round: null,
    startedAt: Date.now(),
    durationMs: vicePriceTransitionMs,
    answerCount: 0,
    revealedPriceCents: null,
    results: [],
  }
  if (isMini('price')) {
    openVicePriceRound(0)
    return
  }
  updateState()
  vicePriceTimer = setTimeout(
    () => openVicePriceRound(0),
    vicePriceTransitionMs,
  )
}

function openVicePriceRound(index: number) {
  const round = vicePriceRounds[index]
  if (!round) return

  clearVicePriceTimer()
  currentVicePriceGuesses.clear()
  applyBlackout('price', index, vicePriceDurationMs)
  state.vicePrice = {
    ...state.vicePrice,
    status: 'round',
    roundIndex: index,
    round: toPublicVicePriceRound(round),
    startedAt: Date.now(),
    durationMs: vicePriceDurationMs,
    answerCount: 0,
    revealedPriceCents: null,
    results: [],
  }
  updateState()
  vicePriceTimer = setTimeout(revealVicePrice, vicePriceDurationMs)
}

function recordVicePriceGuess(
  playerId: string | undefined,
  rawGuess: unknown,
): VicePriceGuessResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player || !player.team) return { ok: false, error: 'Joueur inconnu.' }
  if (typeof rawGuess !== 'string') return { ok: false, error: 'Prix invalide.' }

  const existingGuess = currentVicePriceGuesses.get(player.id)
  if (state.vicePrice.round && existingGuess) {
    return { ok: true, guess: existingGuess.guess }
  }
  if (
    state.vicePrice.status !== 'round' ||
    !state.vicePrice.round ||
    !state.vicePrice.startedAt
  ) {
    return { ok: false, error: 'Aucun produit actif.' }
  }

  const parsedGuess = parsePriceGuess(rawGuess)
  if (!parsedGuess) {
    return { ok: false, error: 'Entre un prix entre 0,01 € et 10 000 000 €.' }
  }

  const responseMs = Date.now() - state.vicePrice.startedAt
  if (responseMs > state.vicePrice.durationMs - blackoutCutMs(player.team, 'price', state.vicePrice.roundIndex)) {
    return { ok: false, error: 'Le temps est écoulé.' }
  }

  currentVicePriceGuesses.set(player.id, {
    guess: parsedGuess.guess,
    guessCents: parsedGuess.guessCents,
    responseMs: Math.max(0, responseMs),
  })
  state.vicePrice.answerCount = currentVicePriceGuesses.size
  updateState()
  maybeRevealVicePriceWhenEveryoneAnswered()
  return { ok: true, guess: parsedGuess.guess }
}

function revealVicePrice() {
  if (state.vicePrice.status !== 'round') return
  const round = vicePriceRounds[state.vicePrice.roundIndex]
  if (!round) return

  clearVicePriceTimer()
  const rankedValidGuesses = [...currentVicePriceGuesses.entries()]
    .filter(([, guess]) => guess.guessCents <= round.priceCents)
    .sort(([, first], [, second]) => {
      const firstDifference = round.priceCents - first.guessCents
      const secondDifference = round.priceCents - second.guessCents
      return firstDifference - secondDifference || first.responseMs - second.responseMs
    })
  const ranks = new Map(
    rankedValidGuesses.map(([playerId], index) => [playerId, index + 1]),
  )

  const results = state.players.map((player) => {
    const guess = currentVicePriceGuesses.get(player.id)
    if (!guess) {
      return {
        playerId: player.id,
        submitted: false,
        guessCents: 0,
        differenceCents: round.priceCents,
        over: false,
        rank: null,
        points: 0,
      }
    }

    const over = guess.guessCents > round.priceCents
    if (over) feedMoleJobs('too-expensive', player.id)
    const rank = over ? null : (ranks.get(player.id) ?? null)
    const differenceCents = Math.abs(round.priceCents - guess.guessCents)
    const points = rank === 1
      ? differenceCents === 0
        ? showConfig.games.price.scoring.exact
        : showConfig.games.price.scoring.first
      : rank === 2 ? showConfig.games.price.scoring.second : 0
    creditPlayer(player, points)
    if (points > 0) feedSideJob('price-scored', player.id)
    return {
      playerId: player.id,
      submitted: true,
      guessCents: guess.guessCents,
      differenceCents,
      over,
      rank,
      points,
    }
  })

  state.vicePrice.status = 'reveal'
  state.vicePrice.startedAt = null
  state.vicePrice.answerCount = currentVicePriceGuesses.size
  state.vicePrice.revealedPriceCents = round.priceCents
  state.vicePrice.results = results
  updateState()
}

function nextVicePriceRound() {
  if (state.vicePrice.status !== 'reveal') return
  const nextIndex = state.vicePrice.roundIndex + 1
  if (nextIndex >= state.vicePrice.totalRounds) {
    showVicePriceScoreboard()
    return
  }
  openVicePriceRound(nextIndex)
}

function showVicePriceScoreboard() {
  if (
    isMini('price') ||
    state.vicePrice.status !== 'reveal' ||
    state.vicePrice.roundIndex !== state.vicePrice.totalRounds - 1
  ) return
  state.vicePrice.status = 'scoreboard'
  state.vicePrice.round = null
  state.vicePrice.startedAt = null
  updateState()
}

function finishVicePrice() {
  const miniEnd = isMini('price') &&
    state.vicePrice.status === 'reveal' &&
    state.vicePrice.roundIndex === state.vicePrice.totalRounds - 1
  if (state.vicePrice.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('price')
  state.vicePrice = createEmptyVicePriceState(true)
  state.showView = 'teams'
  updateState()
}

function maybeRevealVicePriceWhenEveryoneAnswered() {
  if (state.vicePrice.status !== 'round') return
  if (everyConnectedPlayer((player) => currentVicePriceGuesses.has(player.id))) {
    revealVicePrice()
  }
}

function getCurrentVicePriceGuess(playerId: string) {
  if (!state.vicePrice.round) return null
  const guess = currentVicePriceGuesses.get(playerId)
  if (!guess) return null
  return {
    roundId: state.vicePrice.round.id,
    guess: guess.guess,
  }
}

function toPublicVicePriceRound(
  round: VicePriceRoundDefinition,
): PublicVicePriceRound {
  return {
    id: round.publicId,
    name: round.name,
    detail: round.detail,
    image: round.image,
    icon: round.icon,
  }
}

function parsePriceGuess(rawGuess: string) {
  if (rawGuess.length < 1 || rawGuess.length > 20) return null
  const guess = rawGuess.trim()
  if (!guess) return null

  let normalized = guess.replace(/[\s€$£]/g, '')
  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '')
  }
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(normalized)) return null

  const guessCents = Math.round(Number(normalized) * 100)
  if (!Number.isSafeInteger(guessCents) || guessCents < 1 || guessCents > 1_000_000_000) {
    return null
  }
  return {
    guess,
    guessCents,
  }
}

function clearVicePriceTimer() {
  if (vicePriceTimer) clearTimeout(vicePriceTimer)
  vicePriceTimer = undefined
}

function createEmptyBarOuPasBarState(completed = false): RoomState['barOuPasBar'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('bar'),
    roundIndex: 0,
    totalRounds: barOuPasBarRounds.length,
    round: null,
    startedAt: null,
    durationMs: barOuPasBarDurationMs,
    answerCount: 0,
    choiceCounts: { bar: 0, pasBar: 0 },
    revealedVerdict: null,
    revealedSource: null,
    results: [],
  }
}

function startBarOuPasBar() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('bar') ||
    state.barOuPasBar.status !== 'idle' ||
    state.barOuPasBar.completed ||
    !teamsReady
  ) return

  clearBarOuPasBarTimer()
  currentBarVotes.clear()
  state.showView = 'game'
  state.barOuPasBar = {
    ...createEmptyBarOuPasBarState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: barOuPasBarTransitionMs,
  }
  if (isMini('bar')) {
    openBarOuPasBarRound(0)
    return
  }
  updateState()
  barOuPasBarTimer = setTimeout(
    () => openBarOuPasBarRound(0),
    barOuPasBarTransitionMs,
  )
}

function openBarOuPasBarRound(index: number) {
  const round = barOuPasBarRounds[index]
  if (!round) return
  clearBarOuPasBarTimer()
  currentBarVotes.clear()
  applyBlackout('bar', index, barOuPasBarDurationMs)
  state.barOuPasBar = {
    ...state.barOuPasBar,
    status: 'round',
    roundIndex: index,
    round: toPublicBarRound(round),
    startedAt: Date.now(),
    durationMs: barOuPasBarDurationMs,
    answerCount: 0,
    choiceCounts: { bar: 0, pasBar: 0 },
    revealedVerdict: null,
    revealedSource: null,
    results: [],
  }
  updateState()
  barOuPasBarTimer = setTimeout(revealBarOuPasBar, barOuPasBarDurationMs)
}

function recordBarVote(
  playerId: string | undefined,
  choice: unknown,
): BarVoteResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.team) return { ok: false, error: 'Joueur inconnu.' }
  if (choice !== 'bar' && choice !== 'pas-bar') {
    return { ok: false, error: 'Choix invalide.' }
  }
  const existing = currentBarVotes.get(player.id)
  if (state.barOuPasBar.round && existing) return { ok: true, choice: existing.choice }
  if (
    state.barOuPasBar.status !== 'round' ||
    !state.barOuPasBar.round ||
    !state.barOuPasBar.startedAt
  ) {
    return { ok: false, error: 'Aucune punchline active.' }
  }
  const responseMs = Date.now() - state.barOuPasBar.startedAt
  if (responseMs > state.barOuPasBar.durationMs - blackoutCutMs(player.team, 'bar', state.barOuPasBar.roundIndex)) {
    return { ok: false, error: 'Le temps est écoulé.' }
  }
  currentBarVotes.set(player.id, { choice, responseMs: Math.max(0, responseMs) })
  state.barOuPasBar.answerCount = currentBarVotes.size
  updateState()
  maybeRevealBarOuPasBarWhenEveryoneVoted()
  return { ok: true, choice }
}

function revealBarOuPasBar() {
  if (state.barOuPasBar.status !== 'round') return
  const round = barOuPasBarRounds[state.barOuPasBar.roundIndex]
  if (!round) return
  clearBarOuPasBarTimer()
  let bar = 0
  let pasBar = 0
  const results = state.players.map((player) => {
    const vote = currentBarVotes.get(player.id)
    if (vote?.choice === 'bar') bar += 1
    if (vote?.choice === 'pas-bar') pasBar += 1
    if (!vote || vote.choice !== round.verdict) {
      if (vote) feedMoleJobs('bad-bet', player.id)
      return { playerId: player.id, choice: vote?.choice ?? null, points: 0 }
    }
    const remainingRatio = Math.max(
      0,
      1 - vote.responseMs / state.barOuPasBar.durationMs,
    )
    const points = showConfig.games.bar.scoring.base +
      Math.round(showConfig.games.bar.scoring.speedBonus * remainingRatio)
    creditPlayer(player, points)
    return { playerId: player.id, choice: vote.choice, points }
  })
  state.barOuPasBar.status = 'reveal'
  state.barOuPasBar.startedAt = null
  state.barOuPasBar.answerCount = currentBarVotes.size
  state.barOuPasBar.choiceCounts = { bar, pasBar }
  state.barOuPasBar.revealedVerdict = round.verdict
  state.barOuPasBar.revealedSource = round.source
  state.barOuPasBar.results = results
  updateState()
}

function nextBarOuPasBarRound() {
  if (state.barOuPasBar.status !== 'reveal') return
  const nextIndex = state.barOuPasBar.roundIndex + 1
  if (nextIndex >= state.barOuPasBar.totalRounds) {
    showBarOuPasBarScoreboard()
    return
  }
  openBarOuPasBarRound(nextIndex)
}

function showBarOuPasBarScoreboard() {
  if (
    isMini('bar') ||
    state.barOuPasBar.status !== 'reveal' ||
    state.barOuPasBar.roundIndex !== state.barOuPasBar.totalRounds - 1
  ) return
  state.barOuPasBar.status = 'scoreboard'
  state.barOuPasBar.round = null
  state.barOuPasBar.startedAt = null
  updateState()
}

function finishBarOuPasBar() {
  const miniEnd = isMini('bar') &&
    state.barOuPasBar.status === 'reveal' &&
    state.barOuPasBar.roundIndex === state.barOuPasBar.totalRounds - 1
  if (state.barOuPasBar.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('bar')
  state.barOuPasBar = createEmptyBarOuPasBarState(true)
  state.showView = 'teams'
  updateState()
}

function maybeRevealBarOuPasBarWhenEveryoneVoted() {
  if (state.barOuPasBar.status !== 'round') return
  if (everyConnectedPlayer((player) => currentBarVotes.has(player.id))) {
    revealBarOuPasBar()
  }
}

function getCurrentBarVote(playerId: string) {
  if (!state.barOuPasBar.round) return null
  const vote = currentBarVotes.get(playerId)
  if (!vote) return null
  return {
    roundId: state.barOuPasBar.round.id,
    choice: vote.choice,
  }
}

function toPublicBarRound(round: BarOuPasBarRoundDefinition): PublicBarRound {
  return {
    id: round.publicId,
    line: round.line,
  }
}

function clearBarOuPasBarTimer() {
  if (barOuPasBarTimer) clearTimeout(barOuPasBarTimer)
  barOuPasBarTimer = undefined
}

function createEmptyMostWantedState(completed = false): RoomState['mostWanted'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('wanted'),
    roundIndex: 0,
    totalRounds: mostWantedRounds.length,
    round: null,
    startedAt: null,
    durationMs: mostWantedDurationMs,
    answerCount: 0,
    revealedAnswer: null,
    revealedImage: null,
    results: [],
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    remainingMs: mostWantedDurationMs,
    pointsAwarded: 0,
    expectedAnswer: null,
  }
}

function startMostWanted() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('wanted') ||
    state.mostWanted.status !== 'idle' ||
    state.mostWanted.completed ||
    !teamsReady
  ) return

  clearMostWantedTimer()
  state.showView = 'game'
  state.mostWanted = {
    status: 'transition',
    runId: randomUUID(),
    completed: false,
    nextGame: nextSegmentLabel('wanted'),
    roundIndex: 0,
    totalRounds: mostWantedRounds.length,
    round: null,
    startedAt: Date.now(),
    durationMs: mostWantedTransitionMs,
    answerCount: 0,
    revealedAnswer: null,
    revealedImage: null,
    results: [],
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    remainingMs: mostWantedDurationMs,
    pointsAwarded: 0,
    expectedAnswer: null,
  }
  if (isMini('wanted')) {
    openMostWantedRound(0)
    return
  }
  updateState()
  mostWantedTimer = setTimeout(
    () => openMostWantedRound(0),
    mostWantedTransitionMs,
  )
}

function openMostWantedRound(index: number) {
  const round = mostWantedRounds[index]
  if (!round) return

  clearMostWantedTimer()
  applyBlackout('wanted', index, mostWantedDurationMs)
  state.mostWanted = {
    ...state.mostWanted,
    status: 'round',
    roundIndex: index,
    round: toPublicMostWantedRound(round),
    startedAt: Date.now(),
    durationMs: mostWantedDurationMs,
    answerCount: 0,
    revealedAnswer: null,
    revealedImage: null,
    results: [],
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    remainingMs: mostWantedDurationMs,
    pointsAwarded: 0,
    expectedAnswer: round.answer,
  }
  state.buzzOrder = []
  updateState()
  mostWantedTimer = setTimeout(revealMostWanted, mostWantedDurationMs)
}

// Buzzer flow, same as Vice Focus: first buzz stops the clock, the host rules aloud.
function recordMostWantedBuzz(playerId: string | undefined): FocusBuzzResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.team) return { ok: false, error: 'Joueur inconnu.' }
  const wanted = state.mostWanted
  if (wanted.status === 'buzzed' &&
    wanted.buzzedPlayerId !== player.id &&
    !wanted.lockedPlayerIds.includes(player.id)) {
    // Late buzz: kept in the order so the host can pass the hand.
    noteBuzz(player.id, player.team)
    updateState()
    return { ok: true }
  }
  if (wanted.status !== 'round' || !wanted.startedAt) {
    return { ok: false, error: 'Le buzzer est fermé.' }
  }
  if (wanted.lockedPlayerIds.includes(player.id)) {
    return { ok: false, error: 'Tu as déjà tenté ce suspect.' }
  }
  const elapsedMs = Date.now() - wanted.startedAt
  const remainingMs = Math.max(0, wanted.durationMs - elapsedMs)
  if (remainingMs <= blackoutCutMs(player.team, 'wanted', wanted.roundIndex)) {
    if (remainingMs <= 0) revealMostWanted()
    return { ok: false, error: 'Le temps est écoulé.' }
  }
  noteBuzz(player.id, player.team)
  recordBuzzTime(player.id, elapsedMs)
  clearMostWantedTimer()
  wanted.status = 'buzzed'
  wanted.startedAt = null
  wanted.remainingMs = remainingMs
  wanted.buzzedPlayerId = player.id
  updateState()
  return { ok: true }
}

function resolveMostWantedCorrect() {
  const wanted = state.mostWanted
  if (wanted.status !== 'buzzed' || !wanted.buzzedPlayerId) return
  const round = mostWantedRounds[wanted.roundIndex]
  const player = state.players.find((candidate) => candidate.id === wanted.buzzedPlayerId)
  if (!round || !player?.team) return
  // base = points for the right answer; speedBonus scales with the time left at the buzz.
  const remainingRatio = mostWantedDurationMs ? wanted.remainingMs / mostWantedDurationMs : 0
  const points = showConfig.games.wanted.scoring.base +
    Math.round(showConfig.games.wanted.scoring.speedBonus * Math.min(1, remainingRatio))
  creditPlayer(player, points)
  feedSideJob('wanted-right', player.id)
  wanted.correctPlayerId = player.id
  wanted.pointsAwarded = points
  wanted.results = [{ playerId: player.id, points }]
  finishMostWantedReveal(round)
}

function resolveMostWantedWrong() {
  const wanted = state.mostWanted
  if (wanted.status !== 'buzzed' || !wanted.buzzedPlayerId) return
  const wrongPlayerId = wanted.buzzedPlayerId
  if (!wanted.lockedPlayerIds.includes(wrongPlayerId)) {
    wanted.lockedPlayerIds = [...wanted.lockedPlayerIds, wrongPlayerId]
  }
  recordWrongBuzz(wrongPlayerId)
  feedMoleJobs('wrong-track', wrongPlayerId)
  if (state.players.every((player) => wanted.lockedPlayerIds.includes(player.id))) {
    revealMostWanted()
    return
  }
  wanted.status = 'round'
  wanted.startedAt = Date.now()
  wanted.durationMs = wanted.remainingMs
  wanted.buzzedPlayerId = null
  updateState()
  mostWantedTimer = setTimeout(revealMostWanted, wanted.remainingMs)
}

// Time out or host reveal: nobody is paid.
function revealMostWanted() {
  const wanted = state.mostWanted
  if (wanted.status !== 'round' && wanted.status !== 'buzzed') return
  const round = mostWantedRounds[wanted.roundIndex]
  if (!round) return
  wanted.pointsAwarded = 0
  wanted.results = []
  finishMostWantedReveal(round)
}

function finishMostWantedReveal(round: MostWantedRoundDefinition) {
  clearMostWantedTimer()
  const wanted = state.mostWanted
  wanted.status = 'reveal'
  wanted.startedAt = null
  wanted.buzzedPlayerId = null
  wanted.revealedAnswer = round.answer
  wanted.revealedImage = round.originalImage
  updateState()
}

function nextMostWantedRound() {
  if (state.mostWanted.status !== 'reveal') return
  const nextIndex = state.mostWanted.roundIndex + 1
  if (nextIndex >= state.mostWanted.totalRounds) {
    showMostWantedScoreboard()
    return
  }
  openMostWantedRound(nextIndex)
}

function showMostWantedScoreboard() {
  if (
    isMini('wanted') ||
    state.mostWanted.status !== 'reveal' ||
    state.mostWanted.roundIndex !== state.mostWanted.totalRounds - 1
  ) return
  state.mostWanted.status = 'scoreboard'
  state.mostWanted.round = null
  state.mostWanted.startedAt = null
  state.mostWanted.revealedImage = null
  updateState()
}

function finishMostWanted() {
  const miniEnd = isMini('wanted') &&
    state.mostWanted.status === 'reveal' &&
    state.mostWanted.roundIndex === state.mostWanted.totalRounds - 1
  if (state.mostWanted.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('wanted')
  state.mostWanted = createEmptyMostWantedState(true)
  state.showView = 'teams'
  updateState()
}

function toPublicMostWantedRound(
  round: MostWantedRoundDefinition,
): MostWantedRound {
  return {
    id: round.publicId,
    alteredImage: round.alteredImage,
  }
}

function clearMostWantedTimer() {
  if (mostWantedTimer) clearTimeout(mostWantedTimer)
  mostWantedTimer = undefined
}

function createEmptyFocusState(completed = false): RoomState['focus'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('focus'),
    roundIndex: 0,
    totalRounds: focusRounds.length,
    round: null,
    startedAt: null,
    durationMs: focusDurationMs,
    totalDurationMs: focusDurationMs,
    remainingMs: focusDurationMs,
    maxBlurPx: showConfig.games.focus.maxBlurPx,
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    expectedAnswer: null,
    revealedAnswer: null,
    pointsAwarded: 0,
  }
}

function startFocus() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('focus') ||
    state.focus.status !== 'idle' ||
    state.focus.completed ||
    !teamsReady
  ) return

  clearFocusTimer()
  state.showView = 'game'
  state.focus = {
    ...createEmptyFocusState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: focusTransitionMs,
    remainingMs: focusTransitionMs,
  }
  if (isMini('focus')) {
    openFocusRound(0)
    return
  }
  updateState()
  focusTimer = setTimeout(() => openFocusRound(0), focusTransitionMs)
}

function openFocusRound(index: number) {
  const round = focusRounds[index]
  if (!round) return
  clearFocusTimer()
  state.focus = {
    ...state.focus,
    status: 'round',
    roundIndex: index,
    round: toPublicFocusRound(round),
    startedAt: Date.now(),
    durationMs: focusDurationMs,
    totalDurationMs: focusDurationMs,
    remainingMs: focusDurationMs,
    maxBlurPx: showConfig.games.focus.maxBlurPx,
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    expectedAnswer: round.answer,
    revealedAnswer: null,
    pointsAwarded: 0,
  }
  state.buzzOrder = []
  updateState()
  focusTimer = setTimeout(revealFocus, focusDurationMs)
}

function recordFocusBuzz(playerId: string | undefined): FocusBuzzResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.team) return { ok: false, error: 'Joueur inconnu.' }
  if (state.focus.status === 'buzzed' &&
    state.focus.buzzedPlayerId !== player.id &&
    !state.focus.lockedPlayerIds.includes(player.id)) {
    noteBuzz(player.id, player.team)
    updateState()
    return { ok: true }
  }
  if (state.focus.status !== 'round' || !state.focus.startedAt) {
    return { ok: false, error: 'Le buzzer est fermé.' }
  }
  if (state.focus.lockedPlayerIds.includes(player.id)) {
    return { ok: false, error: 'Tu as déjà tenté cette image.' }
  }
  const elapsedMs = Date.now() - state.focus.startedAt
  const remainingMs = Math.max(0, state.focus.durationMs - elapsedMs)
  if (remainingMs <= 0) {
    revealFocus()
    return { ok: false, error: 'Le temps est écoulé.' }
  }
  noteBuzz(player.id, player.team)
  recordBuzzTime(player.id, elapsedMs)
  clearFocusTimer()
  state.focus.status = 'buzzed'
  state.focus.startedAt = null
  state.focus.remainingMs = remainingMs
  state.focus.buzzedPlayerId = player.id
  updateState()
  return { ok: true }
}

function resolveFocusCorrect() {
  if (state.focus.status !== 'buzzed' || !state.focus.buzzedPlayerId) return
  const round = focusRounds[state.focus.roundIndex]
  const player = state.players.find(
    (candidate) => candidate.id === state.focus.buzzedPlayerId,
  )
  if (!round || !player?.team) return
  const remainingRatio = state.focus.totalDurationMs
    ? state.focus.remainingMs / state.focus.totalDurationMs
    : 0
  const points = showConfig.games.focus.scoring.base +
    Math.round(showConfig.games.focus.scoring.speedBonus * remainingRatio)
  creditPlayer(player, points)
  feedSideJob('buzzer-right', player.id)
  state.focus.status = 'reveal'
  state.focus.startedAt = null
  state.focus.correctPlayerId = player.id
  state.focus.revealedAnswer = round.answer
  state.focus.pointsAwarded = points
  updateState()
}

function resolveFocusWrong() {
  if (state.focus.status !== 'buzzed' || !state.focus.buzzedPlayerId) return
  const wrongPlayerId = state.focus.buzzedPlayerId
  if (!state.focus.lockedPlayerIds.includes(wrongPlayerId)) {
    state.focus.lockedPlayerIds = [...state.focus.lockedPlayerIds, wrongPlayerId]
  }
  recordWrongBuzz(wrongPlayerId)
  if (state.players.every((player) => state.focus.lockedPlayerIds.includes(player.id))) {
    revealFocus()
    return
  }
  state.focus.status = 'round'
  state.focus.startedAt = Date.now()
  state.focus.durationMs = state.focus.remainingMs
  state.focus.buzzedPlayerId = null
  updateState()
  focusTimer = setTimeout(revealFocus, state.focus.remainingMs)
}

function revealFocus() {
  if (state.focus.status !== 'round' && state.focus.status !== 'buzzed') return
  const round = focusRounds[state.focus.roundIndex]
  if (!round) return
  clearFocusTimer()
  state.focus.status = 'reveal'
  state.focus.startedAt = null
  state.focus.buzzedPlayerId = null
  state.focus.revealedAnswer = round.answer
  state.focus.pointsAwarded = 0
  updateState()
}

function nextFocusRound() {
  if (state.focus.status !== 'reveal') return
  const nextIndex = state.focus.roundIndex + 1
  if (nextIndex >= state.focus.totalRounds) {
    showFocusScoreboard()
    return
  }
  openFocusRound(nextIndex)
}

function showFocusScoreboard() {
  if (
    isMini('focus') ||
    state.focus.status !== 'reveal' ||
    state.focus.roundIndex !== state.focus.totalRounds - 1
  ) return
  state.focus.status = 'scoreboard'
  state.focus.round = null
  state.focus.startedAt = null
  updateState()
}

function finishFocus() {
  const miniEnd = isMini('focus') &&
    state.focus.status === 'reveal' &&
    state.focus.roundIndex === state.focus.totalRounds - 1
  if (state.focus.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('focus')
  state.focus = createEmptyFocusState(true)
  state.showView = 'teams'
  updateState()
}

function toPublicFocusRound(round: FocusRoundDefinition): PublicFocusRound {
  return {
    id: round.publicId,
    image: round.image,
  }
}

function clearFocusTimer() {
  if (focusTimer) clearTimeout(focusTimer)
  focusTimer = undefined
}

function createEmptyTheHeistState(completed = false): RoomState['theHeist'] {
  const wordsPerCrew = showConfig.games.heist.wordsPerCrew
  const attemptValues = [...showConfig.games.heist.attemptValues]
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('heist'),
    turnIndex: 0,
    // Mot de passe: one turn per secret word.
    totalTurns: wordsPerCrew * 2,
    currentTeam: 'pink',
    clueGiverId: null,
    startedAt: null,
    // No timer in Mot de passe: the host taps each clue and answer.
    durationMs: 0,
    wordIndex: 0,
    wordsPerTurn: 1,
    pointsPerWord: attemptValues[0] ?? 0,
    secretWord: null,
    wordOutcomes: [],
    correctCount: 0,
    passedCount: 0,
    wordsPerCrew,
    startingTeam: 'pink',
    guesserId: null,
    attemptIndex: 0,
    attemptValues,
    currentValue: attemptValues[0] ?? 0,
    clueGiven: false,
    wordAttempts: [],
    wordResult: null,
    wordWinner: null,
    revealedWord: null,
    found: { pink: 0, cyan: 0 },
  }
}

function startTheHeist() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('heist') ||
    state.theHeist.status !== 'idle' ||
    state.theHeist.completed ||
    !teamsReady
  ) return

  clearTheHeistTimer()
  state.showView = 'game'
  state.theHeist = {
    ...createEmptyTheHeistState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: theHeistTransitionMs,
  }
  updateState()
  theHeistTimer = setTimeout(
    () => prepareTheHeistTurn(0),
    theHeistTransitionMs,
  )
}

function otherCrew(team: 'pink' | 'cyan'): 'pink' | 'cyan' {
  return team === 'pink' ? 'cyan' : 'pink'
}

// Picks the guide and guesser of `team` for word `turnIndex`. Crews take turns; inside a crew the
// guide rotates each word that crew opens. With one connected player the guide also guesses.
function assignTheHeistPair(team: 'pink' | 'cyan', turnIndex: number): boolean {
  const guide = getTheHeistClueGiver(team, turnIndex)
  if (!guide?.team) return false
  const mates = state.players.filter(
    (player) => player.team === guide.team && player.connected && player.id !== guide.id,
  )
  const guesser = mates.length > 0 ? mates[Math.floor(turnIndex / 2) % mates.length] : guide
  state.theHeist.currentTeam = guide.team
  state.theHeist.clueGiverId = guide.id
  state.theHeist.guesserId = guesser.id
  return true
}

function prepareTheHeistTurn(turnIndex: number) {
  const startingTeam = turnIndex % 2 === 0 ? 'pink' : 'cyan'
  clearTheHeistTimer()
  state.theHeist = {
    ...state.theHeist,
    status: 'setup',
    turnIndex,
    startingTeam,
    startedAt: null,
    durationMs: 0,
    wordIndex: turnIndex,
    secretWord: null,
    attemptIndex: 0,
    currentValue: state.theHeist.attemptValues[0] ?? 0,
    clueGiven: false,
    wordAttempts: [],
    wordResult: null,
    wordWinner: null,
    revealedWord: null,
  }
  if (!assignTheHeistPair(startingTeam, turnIndex)) return
  updateState()
  emitTheHeistSecret()
}

// host:heist-start-turn: shows the word to the first guide (and the host).
function startTheHeistTurn() {
  if (state.theHeist.status !== 'setup' || !state.theHeist.clueGiverId) return
  const clueGiver = state.players.find(
    (player) => player.id === state.theHeist.clueGiverId,
  )
  if (!clueGiver?.connected) return

  const secretWord = getTheHeistWord(state.theHeist.turnIndex)
  if (!secretWord) return

  clearTheHeistTimer()
  state.theHeist.status = 'turn'
  state.theHeist.startedAt = Date.now()
  state.theHeist.secretWord = secretWord
  state.theHeist.clueGiven = false
  updateState()
  emitTheHeistSecret()
}

// host:heist-clue: the guide said one clue word; the guesser answers now.
function giveTheHeistClue() {
  if (state.theHeist.status !== 'turn' || state.theHeist.clueGiven) return
  state.theHeist.clueGiven = true
  updateState()
}

// host:heist-correct / host:heist-wrong / host:heist-foul (host:heist-pass = wrong).
function resolveTheHeistWord(outcome: 'correct' | 'wrong' | 'foul') {
  const heist = state.theHeist
  if (heist.status !== 'turn' || !heist.secretWord || !heist.clueGiverId) return
  // A right or wrong answer needs a clue first; a foul is the clue itself.
  if (outcome !== 'foul' && !heist.clueGiven) return

  const team = heist.currentTeam
  const value = outcome === 'correct' ? heist.currentValue : 0
  heist.wordAttempts = [...heist.wordAttempts, { team, outcome, value }]

  if (outcome === 'correct') {
    const guide = state.players.find((player) => player.id === heist.clueGiverId)
    if (guide) creditPlayer(guide, value)
    heist.found = { ...heist.found, [team]: heist.found[team] + 1 }
    finishTheHeistWord('found', team)
    return
  }
  if (outcome === 'foul') {
    finishTheHeistWord('lost', null)
    return
  }

  // Wrong answer: the same word goes to the other crew for the next, lower amount.
  const nextAttempt = heist.attemptIndex + 1
  if (nextAttempt >= heist.attemptValues.length) {
    finishTheHeistWord('lost', null)
    return
  }
  const previousGuideId = heist.clueGiverId
  if (!assignTheHeistPair(otherCrew(team), heist.turnIndex)) {
    finishTheHeistWord('lost', null)
    return
  }
  heist.attemptIndex = nextAttempt
  heist.currentValue = heist.attemptValues[nextAttempt] ?? 0
  heist.clueGiven = false
  updateState()
  // The new guide gets the word; the old guide's phone is cleared.
  if (previousGuideId !== heist.clueGiverId) emitTheHeistSecret()
}

function finishTheHeistWord(result: 'found' | 'lost', winner: 'pink' | 'cyan' | null) {
  const heist = state.theHeist
  clearTheHeistTimer()
  heist.wordResult = result
  heist.wordWinner = winner
  heist.revealedWord = heist.secretWord
  heist.secretWord = null
  heist.clueGiven = false
  heist.currentValue = result === 'found' ? heist.currentValue : 0
  heist.wordOutcomes = [...heist.wordOutcomes, result === 'found' ? 'correct' : 'passed']
  if (result === 'found') heist.correctCount += 1
  else heist.passedCount += 1
  if (result === 'found') recordHeistTurn(heist.clueGiverId, 1)
  heist.status = 'summary'
  heist.startedAt = null
  updateState()
  emitTheHeistSecret()
}

// host:heist-end-turn: the host drops the current word (lost, no money).
function endTheHeistTurn() {
  if (state.theHeist.status !== 'turn') return
  finishTheHeistWord('lost', null)
}

function nextTheHeistTurn() {
  if (state.theHeist.status !== 'summary') return
  const nextTurnIndex = state.theHeist.turnIndex + 1
  if (nextTurnIndex >= state.theHeist.totalTurns || !getTheHeistWord(nextTurnIndex)) {
    state.theHeist.status = 'scoreboard'
    state.theHeist.clueGiverId = null
    state.theHeist.guesserId = null
    state.theHeist.secretWord = null
    updateState()
    emitTheHeistSecret()
    return
  }
  prepareTheHeistTurn(nextTurnIndex)
}

function finishTheHeist() {
  if (state.theHeist.status !== 'scoreboard') return
  advanceShowFlow('heist')
  state.theHeist = createEmptyTheHeistState(true)
  state.showView = 'teams'
  updateState()
  emitTheHeistSecret()
}

function getTheHeistClueGiver(
  team: 'pink' | 'cyan',
  turnIndex: number,
): Player | undefined {
  const connectedTeamPlayers = state.players.filter(
    (player) => player.team === team && player.connected,
  )
  const availablePlayers = connectedTeamPlayers.length > 0
    ? connectedTeamPlayers
    : state.players.filter((player) => player.team && player.connected)
  if (availablePlayers.length === 0) return undefined
  const teamTurnIndex = Math.floor(turnIndex / 2)
  return availablePlayers[teamTurnIndex % availablePlayers.length]
}

function getTheHeistWord(turnIndex: number): string | undefined {
  return theHeistWords[turnIndex]
}

function getCurrentHeistSecret(playerId: string): string | null {
  if (
    state.theHeist.status !== 'turn' ||
    state.theHeist.clueGiverId !== playerId
  ) return null
  return state.theHeist.secretWord
}

function emitTheHeistSecret() {
  for (const io of playerIos) io.emit('player:heist-secret', null)
  if (!state.theHeist.clueGiverId || state.theHeist.status !== 'turn') return

  const socketIds = playerSocketIds.get(state.theHeist.clueGiverId)
  for (const socketId of socketIds ?? []) {
    for (const io of playerIos) {
      io.sockets.sockets.get(socketId)?.emit(
        'player:heist-secret',
        state.theHeist.secretWord,
      )
    }
  }
}

function clearTheHeistTimer() {
  if (theHeistTimer) clearTimeout(theHeistTimer)
  theHeistTimer = undefined
}

function createEmptyTheSwitchState(completed = false): RoomState['theSwitch'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('switch'),
    roundIndex: 0,
    totalRounds: 0,
    insiderId: null,
    deciderId: null,
    startedAt: null,
    durationMs: theSwitchBluffDurationMs,
    // What the full bag is worth. Not a secret: only which bag holds it is.
    bagPoints: showConfig.games.switch.points,
    choice: null,
    insiderBag: null,
    moneyHolderId: null,
    winnerTeam: null,
    pointsAwarded: 0,
  }
}

function startTheSwitch() {
  if (
    state.quiz.status !== 'teams' ||
    !canStartSegment('switch') ||
    state.theSwitch.status !== 'idle' ||
    state.theSwitch.completed
  ) return

  const pinkPlayers = shuffledTeamPlayers('pink')
  const cyanPlayers = shuffledTeamPlayers('cyan')
  if (pinkPlayers.length === 0 || pinkPlayers.length !== cyanPlayers.length) return

  switchPairs = pinkPlayers.map((pinkPlayer, index) => index % 2 === 0
    ? { insiderId: pinkPlayer.id, deciderId: cyanPlayers[index]!.id }
    : { insiderId: cyanPlayers[index]!.id, deciderId: pinkPlayer.id })
  clearTheSwitchTimer()
  resetCrowdBet()
  state.showView = 'game'
  state.theSwitch = {
    ...createEmptyTheSwitchState(),
    status: 'transition',
    runId: randomUUID(),
    totalRounds: switchPairs.length,
    startedAt: Date.now(),
    durationMs: theSwitchTransitionMs,
  }
  updateState()
  emitTheSwitchBag()
  theSwitchTimer = setTimeout(() => prepareTheSwitchRound(0), theSwitchTransitionMs)
}

function prepareTheSwitchRound(roundIndex: number) {
  const pair = switchPairs[roundIndex]
  if (!pair) return
  clearTheSwitchTimer()
  resetCrowdBet()
  state.theSwitch = {
    ...state.theSwitch,
    status: 'setup',
    roundIndex,
    insiderId: pair.insiderId,
    deciderId: pair.deciderId,
    startedAt: null,
    durationMs: theSwitchBluffDurationMs,
    choice: null,
    insiderBag: randomInt(2) === 0 ? 'money' : 'empty',
    moneyHolderId: null,
    winnerTeam: null,
    pointsAwarded: 0,
  }
  updateState()
  emitTheSwitchBag()
}

function startTheSwitchBluff() {
  if (state.theSwitch.status !== 'setup' || !state.theSwitch.insiderId) return
  clearTheSwitchTimer()
  state.theSwitch.status = 'bluff'
  state.theSwitch.startedAt = Date.now()
  state.theSwitch.durationMs = theSwitchBluffDurationMs
  openCrowdBet('switch', state.theSwitch.startedAt, theSwitchBluffDurationMs)
  updateState()
  emitTheSwitchBag()
  theSwitchTimer = setTimeout(openTheSwitchDecision, theSwitchBluffDurationMs)
}

function openTheSwitchDecision() {
  if (state.theSwitch.status !== 'bluff') return
  clearTheSwitchTimer()
  state.theSwitch.status = 'decision'
  state.theSwitch.startedAt = null
  closeCrowdBet()
  updateState()
  emitTheSwitchBag()
}

function resolveTheSwitchChoice(
  playerId: string | undefined,
  rawChoice: unknown,
): SwitchChoiceResult {
  if (rawChoice !== 'keep' && rawChoice !== 'switch') {
    return { ok: false, error: 'Choix invalide.' }
  }
  if (state.theSwitch.status !== 'decision') {
    return { ok: false, error: 'La décision n’est pas ouverte.' }
  }
  if (playerId && playerId !== state.theSwitch.deciderId) {
    return { ok: false, error: 'Seul le décideur peut choisir.' }
  }
  if (!state.theSwitch.insiderId || !state.theSwitch.deciderId || !state.theSwitch.insiderBag) {
    return { ok: false, error: 'Manche incomplète.' }
  }

  const insiderStartsWithMoney = state.theSwitch.insiderBag === 'money'
  const insiderKeepsBag = rawChoice === 'keep'
  const moneyHolderId = insiderStartsWithMoney === insiderKeepsBag
    ? state.theSwitch.insiderId
    : state.theSwitch.deciderId
  const moneyHolder = state.players.find((player) => player.id === moneyHolderId)
  if (!moneyHolder?.team) return { ok: false, error: 'Joueur introuvable.' }

  creditPlayer(moneyHolder, showConfig.games.switch.points)
  recordSwitchResult(moneyHolder.id, insiderStartsWithMoney, moneyHolderId === state.theSwitch.insiderId)
  state.theSwitch.status = 'result'
  state.theSwitch.choice = rawChoice
  state.theSwitch.moneyHolderId = moneyHolderId
  state.theSwitch.winnerTeam = moneyHolder.team
  state.theSwitch.pointsAwarded = showConfig.games.switch.points
  settleCrowdBet(moneyHolderId === state.theSwitch.insiderId ? 'insider' : 'decider')
  updateState()
  emitTheSwitchBag()
  return { ok: true, choice: rawChoice }
}

function nextTheSwitchRound() {
  if (state.theSwitch.status !== 'result') return
  const nextRoundIndex = state.theSwitch.roundIndex + 1
  if (nextRoundIndex >= state.theSwitch.totalRounds) {
    state.theSwitch.status = 'scoreboard'
    resetCrowdBet()
    state.theSwitch.insiderId = null
    state.theSwitch.deciderId = null
    state.theSwitch.insiderBag = null
    state.theSwitch.moneyHolderId = null
    updateState()
    emitTheSwitchBag()
    return
  }
  prepareTheSwitchRound(nextRoundIndex)
}

function finishTheSwitch() {
  if (state.theSwitch.status !== 'scoreboard') return
  advanceShowFlow('switch')
  resetCrowdBet()
  state.theSwitch = createEmptyTheSwitchState(true)
  switchPairs = []
  state.showView = 'teams'
  updateState()
  emitTheSwitchBag()
}

function shuffledTeamPlayers(team: 'pink' | 'cyan'): Player[] {
  const players = state.players.filter((player) => player.team === team && player.connected)
  for (let index = players.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1)
    ;[players[index], players[swapIndex]] = [players[swapIndex]!, players[index]!]
  }
  return players
}

function getCurrentSwitchBag(playerId: string): SwitchBagContent | null {
  if (
    state.theSwitch.insiderId !== playerId ||
    !['setup', 'bluff', 'decision'].includes(state.theSwitch.status)
  ) return null
  return state.theSwitch.insiderBag
}

function emitTheSwitchBag() {
  for (const io of playerIos) io.emit('player:switch-bag', null)
  if (!state.theSwitch.insiderId) return
  const bag = getCurrentSwitchBag(state.theSwitch.insiderId)
  if (!bag) return
  const socketIds = playerSocketIds.get(state.theSwitch.insiderId)
  for (const socketId of socketIds ?? []) {
    for (const io of playerIos) {
      io.sockets.sockets.get(socketId)?.emit('player:switch-bag', bag)
    }
  }
}

function clearTheSwitchTimer() {
  if (theSwitchTimer) clearTimeout(theSwitchTimer)
  theSwitchTimer = undefined
}

function emptySafeCrew(): RoomState['safeCracker']['crews']['pink'] {
  return {
    hasPlayers: false,
    open: false,
    openedAfterMs: null,
    wrongAttempts: 0,
    lockedAt: null,
    points: 0,
  }
}

function createEmptySafeCrackerState(completed = false): RoomState['safeCracker'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('safe'),
    roundIndex: 0,
    totalRounds: safeRounds.length,
    startedAt: null,
    durationMs: safeDurationMs,
    lockoutMs: safeLockoutMs,
    kind: safeRounds[0]?.pink.kind ?? 'code',
    answerLength: safeRounds[0]?.pink.code.length ?? 4,
    crews: { pink: emptySafeCrew(), cyan: emptySafeCrew() },
    reveal: null,
    hostCodes: null,
  }
}

function toSafeCrackerState(includeHostSecrets: boolean): RoomState['safeCracker'] {
  const game = state.safeCracker
  return {
    ...game,
    crews: { pink: { ...game.crews.pink }, cyan: { ...game.crews.cyan } },
    reveal: game.reveal
      ? {
        pink: { ...game.reveal.pink, clues: game.reveal.pink.clues.map((clue) => ({ ...clue, holders: [...clue.holders] })) },
        cyan: { ...game.reveal.cyan, clues: game.reveal.cyan.clues.map((clue) => ({ ...clue, holders: [...clue.holders] })) },
      }
      : null,
    hostCodes: includeHostSecrets && game.hostCodes ? { ...game.hostCodes } : null,
  }
}

function startSafeCracker() {
  if (
    state.quiz.status !== 'teams' ||
    !canStartSegment('safe') ||
    state.safeCracker.status !== 'idle' ||
    state.safeCracker.completed ||
    !connectedPlayersHaveTeams() ||
    safeRounds.length === 0
  ) return

  clearSafeTimer()
  state.showView = 'game'
  state.safeCracker = {
    ...createEmptySafeCrackerState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: safeTransitionMs,
  }
  if (isMini('safe')) {
    prepareSafeRound(0)
    return
  }
  updateState()
  safeTimer = setTimeout(() => prepareSafeRound(0), safeTransitionMs)
}

function prepareSafeRound(roundIndex: number) {
  const round = safeRounds[roundIndex]
  if (!round) return
  clearSafeTimer()

  // Deal each crew's clues to its connected players, in random order.
  // Fewer players than clues: a player holds several. More players: clues are reused.
  safeDeals.clear()
  const holders: Record<CrewId, string[][]> = { pink: [], cyan: [] }
  const crews = { pink: emptySafeCrew(), cyan: emptySafeCrew() }
  for (const team of ['pink', 'cyan'] as const) {
    const clues = round[team].clues
    const crewPlayers = shuffledTeamPlayers(team)
    holders[team] = clues.map(() => [])
    crews[team].hasPlayers = crewPlayers.length > 0
    if (crewPlayers.length === 0) continue
    const assignments = Math.max(crewPlayers.length, clues.length)
    for (let index = 0; index < assignments; index += 1) {
      const holder = crewPlayers[index % crewPlayers.length]!
      const clueIndex = index % clues.length
      safeDeals.set(holder.id, [...(safeDeals.get(holder.id) ?? []), clues[clueIndex]!])
      holders[team][clueIndex]!.push(holder.id)
    }
  }
  safeSecret = { round, holders }
  applyBlackout('safe', roundIndex, safeDurationMs)

  state.safeCracker = {
    ...state.safeCracker,
    status: 'round',
    roundIndex,
    totalRounds: safeRounds.length,
    startedAt: Date.now(),
    durationMs: safeDurationMs,
    lockoutMs: safeLockoutMs,
    kind: round.pink.kind,
    answerLength: round.pink.code.length,
    crews,
    reveal: null,
    hostCodes: { pink: round.pink.code, cyan: round.cyan.code },
  }
  updateState()
  emitSafeClues()
  safeTimer = setTimeout(revealSafeCracker, safeDurationMs)
}

function recordSafeCode(playerId: string | undefined, rawCode: unknown): SafeCodeResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.connected || !player.team) return { ok: false, error: 'Joueur inconnu.' }
  if (state.safeCracker.status !== 'round' || !safeSecret) {
    return { ok: false, error: 'Le coffre n’est pas ouvert.' }
  }
  const team = player.team
  const target = safeSecret.round[team]
  let attempt: string
  if (target.kind === 'word') {
    if (typeof rawCode !== 'string' || rawCode.length > 40) return { ok: false, error: 'Entre un mot.' }
    attempt = normalizeSafeWord(rawCode)
    if (!/^[A-Z]{1,40}$/.test(attempt)) return { ok: false, error: 'Entre un mot, sans chiffres.' }
  } else {
    if (typeof rawCode !== 'string' || !/^\d{4}$/.test(rawCode)) {
      return { ok: false, error: 'Entre quatre chiffres.' }
    }
    attempt = rawCode
  }
  const crew = state.safeCracker.crews[team]
  if (!crew.hasPlayers) return { ok: false, error: 'Ton crew ne joue pas ce coffre.' }
  if (crew.open) return { ok: false, error: 'Votre coffre est déjà ouvert.' }
  const now = Date.now()
  const safeDeadline = (state.safeCracker.startedAt ?? now) + state.safeCracker.durationMs -
    blackoutCutMs(team, 'safe', state.safeCracker.roundIndex)
  if (now > safeDeadline) return { ok: false, error: 'Le temps est écoulé.' }
  if (crew.lockedAt !== null && now < crew.lockedAt + state.safeCracker.lockoutMs) {
    return { ok: false, error: 'Clavier verrouillé. Patientez.' }
  }

  if (attempt !== target.code) {
    feedMoleJobs('false-combo', player.id)
    crew.wrongAttempts += 1
    crew.lockedAt = now
    updateState()
    return { ok: true, opened: false }
  }

  const rival = state.safeCracker.crews[team === 'pink' ? 'cyan' : 'pink']
  const points = rival.open
    ? showConfig.games.safe.scoring.second
    : showConfig.games.safe.scoring.first
  crew.open = true
  crew.openedAfterMs = now - (state.safeCracker.startedAt ?? now)
  crew.points = points
  crew.lockedAt = null
  addCrewPoints(team, points, player.id, { attribute: true })
  feedSideJob('safe-opened', player.id)
  recordSafeOpening(team, crew.openedAfterMs ?? 0)
  updateState()
  if (Object.values(state.safeCracker.crews).every((candidate) => !candidate.hasPlayers || candidate.open)) {
    revealSafeCracker()
  }
  return { ok: true, opened: true }
}

// « tresor », « TRÉSOR » and « Trésor » all become TRESOR.
function normalizeSafeWord(raw: string) {
  return raw.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
}

function revealSafeCracker() {
  if (state.safeCracker.status !== 'round' || !safeSecret) return
  clearSafeTimer()
  const nickname = (id: string) => state.players.find((player) => player.id === id)?.nickname ?? 'Joueur'
  const revealCrew = (team: CrewId) => ({
    code: safeSecret!.round[team].code,
    clues: safeSecret!.round[team].clues.map((text, index) => ({
      text,
      holders: safeSecret!.holders[team][index]!.map(nickname),
    })),
  })
  state.safeCracker.status = 'reveal'
  state.safeCracker.startedAt = null
  state.safeCracker.hostCodes = null
  state.safeCracker.reveal = { pink: revealCrew('pink'), cyan: revealCrew('cyan') }
  safeDeals.clear()
  updateState()
  emitSafeClues()
}

function nextSafeRound() {
  if (state.safeCracker.status !== 'reveal') return
  const nextRoundIndex = state.safeCracker.roundIndex + 1
  if (nextRoundIndex >= state.safeCracker.totalRounds) {
    showSafeScoreboard()
    return
  }
  prepareSafeRound(nextRoundIndex)
}

function showSafeScoreboard() {
  if (isMini('safe') || state.safeCracker.status !== 'reveal') return
  state.safeCracker.status = 'scoreboard'
  updateState()
}

function finishSafeCracker() {
  const miniEnd = isMini('safe') &&
    state.safeCracker.status === 'reveal' &&
    state.safeCracker.roundIndex === state.safeCracker.totalRounds - 1
  if (state.safeCracker.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('safe')
  clearSafeTimer()
  safeSecret = null
  safeDeals.clear()
  state.safeCracker = createEmptySafeCrackerState(true)
  state.showView = 'teams'
  updateState()
  emitSafeClues()
}

function getCurrentSafeClues(playerId: string): string[] | null {
  if (state.safeCracker.status !== 'round') return null
  const clues = safeDeals.get(playerId)
  return clues ? [...clues] : null
}

function emitSafeClues() {
  for (const io of playerIos) io.emit('player:safe-clues', null)
  if (state.safeCracker.status !== 'round') return
  for (const [playerId, clues] of safeDeals) {
    for (const socketId of playerSocketIds.get(playerId) ?? []) {
      for (const io of playerIos) {
        io.sockets.sockets.get(socketId)?.emit('player:safe-clues', clues)
      }
    }
  }
}

function clearSafeTimer() {
  if (safeTimer) clearTimeout(safeTimer)
  safeTimer = undefined
}

function createEmptyDyePackState(completed = false): RoomState['dyePack'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('dye'),
    roundIndex: 0,
    totalRounds: dyeThemes.length,
    theme: null,
    holderId: null,
    holderTeam: null,
    startedAt: null,
    durationMs: dyeTransitionMs,
    passCount: 0,
    boomTeam: null,
    penalty: showConfig.games.dye.penalty,
  }
}

function startDyePack() {
  if (
    state.quiz.status !== 'teams' ||
    !canStartSegment('dye') ||
    state.dyePack.status !== 'idle' ||
    state.dyePack.completed ||
    !connectedPlayersHaveTeams() ||
    dyeThemes.length === 0
  ) return
  clearDyeTimer()
  dyeCursors = { pink: 0, cyan: 0 }
  state.showView = 'game'
  state.dyePack = {
    ...createEmptyDyePackState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: dyeTransitionMs,
  }
  if (isMini('dye')) {
    prepareDyeRound(0)
    return
  }
  updateState()
  dyeTimer = setTimeout(() => prepareDyeRound(0), dyeTransitionMs)
}

function nextDyeHolder(team: CrewId): Player | undefined {
  const members = state.players.filter((player) => player.team === team && player.connected)
  if (members.length === 0) return undefined
  const holder = members[dyeCursors[team] % members.length]
  dyeCursors[team] += 1
  return holder
}

function prepareDyeRound(roundIndex: number) {
  const theme = dyeThemes[roundIndex]
  if (!theme) return
  clearDyeTimer()
  const startingTeam: CrewId = roundIndex % 2 === 0 ? 'pink' : 'cyan'
  const holder = nextDyeHolder(startingTeam) ?? nextDyeHolder(startingTeam === 'pink' ? 'cyan' : 'pink')
  if (!holder?.team) return
  state.dyePack = {
    ...state.dyePack,
    status: 'ready',
    roundIndex,
    totalRounds: dyeThemes.length,
    theme: theme.theme,
    holderId: holder.id,
    holderTeam: holder.team,
    startedAt: null,
    passCount: 0,
    boomTeam: null,
    penalty: showConfig.games.dye.penalty,
  }
  updateState()
}

function launchDyeBag() {
  if (state.dyePack.status !== 'ready') return
  clearDyeTimer()
  // The round time stays in this closure. It is never written to state or sent to a client.
  const fuseMs = showConfig.games.dye.roundDurationMs
  state.dyePack.status = 'live'
  state.dyePack.startedAt = null
  updateState()
  dyeTimer = setTimeout(explodeDyeBag, fuseMs)
}

function acceptDyeAnswer() {
  if (state.dyePack.status !== 'live' || !state.dyePack.holderTeam) return
  const passerId = state.dyePack.holderId
  const rival: CrewId = state.dyePack.holderTeam === 'pink' ? 'cyan' : 'pink'
  // Always pass to the rival crew, so crews strictly alternate; each crew cycles its own players.
  // shortcut: with nobody connected on the rival crew (solo testing), pass within the same crew.
  const next = nextDyeHolder(rival) ?? nextDyeHolder(state.dyePack.holderTeam)
  if (!next?.team) return
  state.dyePack.holderId = next.id
  state.dyePack.holderTeam = next.team
  state.dyePack.passCount += 1
  feedSideJob('dye-passed', passerId)
  updateState()
}

function explodeDyeBag() {
  if (state.dyePack.status !== 'live' || !state.dyePack.holderTeam) return
  clearDyeTimer()
  const penalty = showConfig.games.dye.penalty
  addCrewPoints(state.dyePack.holderTeam, -penalty, state.dyePack.holderId)
  recordDyeCaught(state.dyePack.holderId)
  state.dyePack.status = 'boom'
  state.dyePack.boomTeam = state.dyePack.holderTeam
  state.dyePack.penalty = penalty
  updateState()
}

function nextDyeRound() {
  if (state.dyePack.status !== 'boom') return
  const next = state.dyePack.roundIndex + 1
  if (next >= state.dyePack.totalRounds) {
    if (isMini('dye')) return
    state.dyePack.status = 'scoreboard'
    state.dyePack.holderId = null
    updateState()
    return
  }
  prepareDyeRound(next)
}

function finishDyePack() {
  const miniEnd = isMini('dye') &&
    state.dyePack.status === 'boom' &&
    state.dyePack.roundIndex === state.dyePack.totalRounds - 1
  if (state.dyePack.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('dye')
  clearDyeTimer()
  state.dyePack = createEmptyDyePackState(true)
  state.showView = 'teams'
  updateState()
}

function clearDyeTimer() {
  if (dyeTimer) clearTimeout(dyeTimer)
  dyeTimer = undefined
}

function toBuyInState(): RoomState['buyIn'] {
  const game = state.buyIn
  return {
    ...game,
    bankerIds: { ...game.bankerIds },
    caps: { ...game.caps },
    sealed: { ...game.sealed },
    payout: game.payout
      ? { pink: { ...game.payout.pink }, cyan: { ...game.payout.cyan }, winner: game.payout.winner }
      : null,
  }
}

function toAlibiState(): RoomState['alibi'] {
  const game = state.alibi
  return {
    ...game,
    suspectIds: [...game.suspectIds],
    answeredIds: [...game.answeredIds],
    answers: game.answers ? game.answers.map((answer) => ({ ...answer })) : null,
    turnResults: game.turnResults.map((result) => ({ ...result })),
  }
}

function createEmptyAlibiState(completed = false): RoomState['alibi'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('alibi'),
    turnIndex: 0,
    totalTurns: showConfig.games.alibi.turns,
    team: null,
    suspectIds: [],
    scenario: null,
    questionIndex: 0,
    totalQuestions: 0,
    question: null,
    startedAt: null,
    durationMs: alibiTransitionMs,
    answeredIds: [],
    answers: null,
    matched: null,
    matchPoints: showConfig.games.alibi.matchPoints,
    turnResults: [],
    turnPoints: 0,
  }
}

function connectedCrew(team: CrewId): Player[] {
  return state.players.filter((player) => player.team === team && player.connected)
}

function startAlibi(solo = false) {
  if (
    state.quiz.status !== 'teams' ||
    !canStartSegment('alibi') ||
    state.alibi.status !== 'idle' ||
    state.alibi.completed ||
    (!solo && !connectedPlayersHaveTeams())
  ) return
  // A crew needs two connected players to take a turn. Test mode lowers it to one.
  alibiMinCrew = solo ? 1 : 2
  alibiTeams = (['pink', 'cyan'] as const).filter((team) => connectedCrew(team).length >= alibiMinCrew)
  if (alibiTeams.length === 0) return
  clearAlibiTimer()
  alibiUsedSuspects = new Set()
  alibiAnswers.clear()
  state.showView = 'game'
  state.alibi = {
    ...createEmptyAlibiState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: alibiTransitionMs,
  }
  updateState()
  alibiTimer = setTimeout(() => prepareAlibiTurn(0), alibiTransitionMs)
}

function prepareAlibiTurn(turnIndex: number) {
  clearAlibiTimer()
  alibiAnswers.clear()
  resetCrowdBet()
  const planned = alibiTeams[turnIndex % alibiTeams.length]!
  const candidates = [planned, ...alibiTeams.filter((team) => team !== planned)]
  const team = candidates.find((candidate) => connectedCrew(candidate).length >= alibiMinCrew)
  const scenario = alibiScenariosList[turnIndex % alibiScenariosList.length]
  if (!team || !scenario) {
    state.alibi.status = 'scoreboard'
    state.alibi.suspectIds = []
    updateState()
    return
  }
  // Prefer players who have not been suspects yet.
  const crew = connectedCrew(team)
  const shuffle = (list: Player[]) => {
    for (let index = list.length - 1; index > 0; index -= 1) {
      const swap = randomInt(index + 1)
      ;[list[index], list[swap]] = [list[swap]!, list[index]!]
    }
    return list
  }
  const ordered = [
    ...shuffle(crew.filter((player) => !alibiUsedSuspects.has(player.id))),
    ...shuffle(crew.filter((player) => alibiUsedSuspects.has(player.id))),
  ]
  const suspects = ordered.slice(0, 2)
  suspects.forEach((player) => alibiUsedSuspects.add(player.id))
  alibiQuestions = scenario.questions.slice(0, Math.min(showConfig.games.alibi.questionsPerTurn, scenario.questions.length))
  state.alibi = {
    ...state.alibi,
    status: 'setup',
    turnIndex,
    totalTurns: showConfig.games.alibi.turns,
    team,
    suspectIds: suspects.map((player) => player.id),
    scenario: scenario.prompt,
    questionIndex: 0,
    totalQuestions: alibiQuestions.length,
    question: null,
    startedAt: null,
    answeredIds: [],
    answers: null,
    matched: null,
    turnResults: [],
    turnPoints: 0,
  }
  updateState()
}

function startAlibiPrep() {
  if (state.alibi.status !== 'setup') return
  clearAlibiTimer()
  state.alibi.status = 'prep'
  state.alibi.startedAt = Date.now()
  state.alibi.durationMs = alibiPrepMs
  openCrowdBet('alibi', state.alibi.startedAt, alibiPrepMs)
  updateState()
  alibiTimer = setTimeout(() => openAlibiQuestion(0), alibiPrepMs)
}

function endAlibiPrep() {
  if (state.alibi.status !== 'prep') return
  openAlibiQuestion(0)
}

function openAlibiQuestion(questionIndex: number) {
  const question = alibiQuestions[questionIndex]
  if (!question) return
  clearAlibiTimer()
  alibiAnswers.clear()
  closeCrowdBet()
  state.alibi = {
    ...state.alibi,
    status: 'question',
    questionIndex,
    question,
    startedAt: Date.now(),
    durationMs: alibiAnswerMs,
    answeredIds: [],
    answers: null,
    matched: null,
  }
  updateState()
  alibiTimer = setTimeout(revealAlibiAnswers, alibiAnswerMs)
}

function recordAlibiAnswer(playerId: string | undefined, rawAnswer: unknown): AlibiAnswerResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.connected) return { ok: false, error: 'Joueur inconnu.' }
  if (state.alibi.status !== 'question') return { ok: false, error: 'La question n’est pas ouverte.' }
  if (!state.alibi.suspectIds.includes(player.id)) return { ok: false, error: 'Seuls les suspects répondent.' }
  if (alibiAnswers.has(player.id)) return { ok: false, error: 'Tu as déjà répondu.' }
  if (typeof rawAnswer !== 'string') return { ok: false, error: 'Réponse invalide.' }
  const answer = rawAnswer.trim()
  if (answer.length < 1 || answer.length > 60) {
    return { ok: false, error: 'La réponse doit contenir entre 1 et 60 caractères.' }
  }
  alibiAnswers.set(player.id, answer)
  state.alibi.answeredIds = [...state.alibi.answeredIds, player.id]
  updateState()
  const connectedSuspects = state.alibi.suspectIds.filter(
    (id) => state.players.find((candidate) => candidate.id === id)?.connected,
  )
  if (connectedSuspects.length > 0 && connectedSuspects.every((id) => alibiAnswers.has(id))) {
    revealAlibiAnswers()
  }
  return { ok: true, answer }
}

function revealAlibiAnswers() {
  if (state.alibi.status !== 'question') return
  clearAlibiTimer()
  state.alibi.status = 'compare'
  state.alibi.startedAt = null
  state.alibi.answers = state.alibi.suspectIds.map((id) => ({
    playerId: id,
    text: alibiAnswers.get(id) ?? null,
  }))
  updateState()
}

function judgeAlibi(matched: boolean) {
  if (state.alibi.status !== 'compare' || !state.alibi.team) return
  const points = showConfig.games.alibi.matchPoints
  if (matched && points > 0) {
    addCrewPoints(state.alibi.team, points, state.alibi.suspectIds[0])
    state.alibi.turnPoints += points
  }
  if (matched) recordAlibiMatch(state.alibi.suspectIds)
  state.alibi.status = 'verdict'
  state.alibi.matched = matched
  state.alibi.turnResults = [
    ...state.alibi.turnResults,
    { question: state.alibi.question ?? '', matched },
  ]
  updateState()
}

function nextAlibi() {
  if (state.alibi.status === 'verdict') {
    const next = state.alibi.questionIndex + 1
    if (next < state.alibi.totalQuestions) openAlibiQuestion(next)
    else {
      state.alibi.status = 'summary'
      state.alibi.question = null
      // The alibi holds when more than half of the turn's questions were judged a match.
      const matches = state.alibi.turnResults.filter((result) => result.matched).length
      settleCrowdBet(matches * 2 > state.alibi.turnResults.length ? 'holds' : 'falls')
      updateState()
    }
    return
  }
  if (state.alibi.status === 'summary') {
    const next = state.alibi.turnIndex + 1
    if (next >= state.alibi.totalTurns) {
      state.alibi.status = 'scoreboard'
      resetCrowdBet()
      state.alibi.suspectIds = []
      state.alibi.scenario = null
      updateState()
    } else {
      prepareAlibiTurn(next)
    }
  }
}

function finishAlibi() {
  if (state.alibi.status !== 'scoreboard') return
  advanceShowFlow('alibi')
  resetCrowdBet()
  clearAlibiTimer()
  alibiAnswers.clear()
  state.alibi = createEmptyAlibiState(true)
  state.showView = 'teams'
  updateState()
}

function clearAlibiTimer() {
  if (alibiTimer) clearTimeout(alibiTimer)
  alibiTimer = undefined
}

function createEmptyBuyInState(completed = false): RoomState['buyIn'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    target: nextSegmentLabel('buyin'),
    startedAt: null,
    durationMs: buyInDurationMs,
    step: buyInStep,
    maxBet: buyInMaxBet,
    bankerIds: { pink: null, cyan: null },
    caps: { pink: 0, cyan: 0 },
    sealed: { pink: false, cyan: false },
    payout: null,
  }
}

// Betting, sealed and payout take over the show. Pending only waits for the target game.
function buyInBusy(): boolean {
  return ['betting', 'sealed', 'payout'].includes(state.buyIn.status)
}

function buyInCap(team: CrewId): number {
  const total = getTeamScoreById(team)
  const rounded = Math.floor(total / buyInStep) * buyInStep
  return Math.max(0, Math.min(rounded, buyInMaxBet))
}

function startBuyIn() {
  if (
    state.quiz.status !== 'teams' ||
    !canStartSegment('buyin') ||
    state.buyIn.status !== 'idle' ||
    state.buyIn.completed ||
    !connectedPlayersHaveTeams()
  ) return
  const targetSegment = showConfig.sequence[showConfig.sequence.indexOf('buyin') + 1]
  if (!targetSegment) return
  clearBuyInTimer()
  buyInTarget = targetSegment
  buyInBaseline = null
  buyInBets = { pink: null, cyan: null }
  const bankerIds: Record<CrewId, string | null> = { pink: null, cyan: null }
  const sealed: Record<CrewId, boolean> = { pink: false, cyan: false }
  for (const team of ['pink', 'cyan'] as const) {
    const banker = shuffledTeamPlayers(team)[0]
    bankerIds[team] = banker?.id ?? null
    if (!banker) {
      // A crew nobody is playing for bets nothing.
      buyInBets[team] = 0
      sealed[team] = true
    }
  }
  state.showView = 'game'
  state.buyIn = {
    ...createEmptyBuyInState(),
    status: 'betting',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: buyInDurationMs,
    bankerIds,
    caps: { pink: buyInCap('pink'), cyan: buyInCap('cyan') },
    sealed,
  }
  updateState()
  emitBuyInBets()
  buyInTimer = setTimeout(closeBuyInBetting, buyInDurationMs)
}

function placeBuyInBet(playerId: string | undefined, rawAmount: unknown): BuyInBetResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.connected || !player.team) return { ok: false, error: 'Joueur inconnu.' }
  if (state.buyIn.status !== 'betting') return { ok: false, error: 'Les mises sont fermées.' }
  const team = player.team
  if (state.buyIn.bankerIds[team] !== player.id) return { ok: false, error: 'Seul le banquier peut miser.' }
  if (buyInBets[team] !== null) return { ok: false, error: 'Ta mise est déjà scellée.' }
  if (typeof rawAmount !== 'number' || !Number.isInteger(rawAmount)) {
    return { ok: false, error: 'Mise invalide.' }
  }
  if (rawAmount < 0 || rawAmount > state.buyIn.caps[team] || rawAmount % buyInStep !== 0) {
    return { ok: false, error: 'Cette mise n’est pas autorisée.' }
  }
  buyInBets[team] = rawAmount
  state.buyIn.sealed = { ...state.buyIn.sealed, [team]: true }
  updateState()
  emitBuyInBets()
  if (state.buyIn.sealed.pink && state.buyIn.sealed.cyan) closeBuyInBetting()
  return { ok: true, amount: rawAmount }
}

function closeBuyInBetting() {
  if (state.buyIn.status !== 'betting') return
  clearBuyInTimer()
  // An unsealed bet is worth nothing when time runs out.
  for (const team of ['pink', 'cyan'] as const) {
    if (buyInBets[team] === null) buyInBets[team] = 0
  }
  state.buyIn.status = 'sealed'
  state.buyIn.startedAt = null
  state.buyIn.sealed = { pink: true, cyan: true }
  updateState()
  emitBuyInBets()
}

function continueBuyIn() {
  if (state.buyIn.status !== 'sealed') return
  buyInBaseline = { pink: getTeamScoreById('pink'), cyan: getTeamScoreById('cyan') }
  advanceShowFlow('buyin')
  state.buyIn.status = 'pending'
  state.buyIn.completed = true
  state.showView = 'teams'
  updateState()
}

// Called from advanceShowFlow when the target game completes.
function settleBuyIn() {
  if (state.buyIn.status !== 'pending' || !buyInBaseline) return
  const gains = {
    pink: getTeamScoreById('pink') - buyInBaseline.pink,
    cyan: getTeamScoreById('cyan') - buyInBaseline.cyan,
  }
  const winner: CrewId | 'tie' = gains.pink === gains.cyan ? 'tie' : gains.pink > gains.cyan ? 'pink' : 'cyan'
  const result = (team: CrewId) => {
    const bet = buyInBets[team] ?? 0
    const delta = winner === 'tie' ? 0 : winner === team ? bet : (-bet || 0)
    if (delta !== 0) addCrewPoints(team, delta, null, { source: 'buyin' })
    return { gain: gains[team], bet, delta }
  }
  const payout = { pink: result('pink'), cyan: result('cyan'), winner }
  buyInBets = { pink: null, cyan: null }
  buyInBaseline = null
  state.buyIn.status = 'payout'
  state.buyIn.payout = payout
  state.showView = 'teams'
  emitBuyInBets()
}

function dismissBuyIn() {
  if (state.buyIn.status !== 'payout') return
  state.buyIn = createEmptyBuyInState(true)
  updateState()
}

function getCurrentBuyInBet(playerId: string): number | null {
  if (!['betting', 'sealed', 'pending'].includes(state.buyIn.status)) return null
  for (const team of ['pink', 'cyan'] as const) {
    if (state.buyIn.bankerIds[team] === playerId) return buyInBets[team]
  }
  return null
}

function emitBuyInBets() {
  for (const io of playerIos) io.emit('player:buyin-bet', null)
  for (const team of ['pink', 'cyan'] as const) {
    const bankerId = state.buyIn.bankerIds[team]
    const amount = bankerId ? getCurrentBuyInBet(bankerId) : null
    if (!bankerId || amount === null) continue
    for (const socketId of playerSocketIds.get(bankerId) ?? []) {
      for (const io of playerIos) io.sockets.sockets.get(socketId)?.emit('player:buyin-bet', amount)
    }
  }
}

function clearBuyInTimer() {
  if (buyInTimer) clearTimeout(buyInTimer)
  buyInTimer = undefined
}

function createEmptyViceFmState(completed = false): RoomState['viceFm'] {
  return {
    status: 'idle',
    runId: null,
    completed,
    nextGame: nextSegmentLabel('fm'),
    roundIndex: 0,
    totalRounds: viceFmRounds.length,
    round: null,
    startedAt: null,
    durationMs: viceFmDurationMs,
    answerCount: 0,
    revealedTitle: null,
    revealedArtist: null,
    revealAudioUrl: null,
    cover: null,
    palette: null,
    results: [],
    playback: { playing: false, positionMs: 0, setAt: Date.now(), volume: fmVolume },
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    pointsAwarded: 0,
    expectedAnswer: null,
  }
}

function currentFmPositionMs(playback: RoomState['viceFm']['playback'], now = Date.now()) {
  return playback.playing ? playback.positionMs + Math.max(0, now - playback.setAt) : playback.positionMs
}

// Moves the TV's song. Other games (Vice FM buzzers) call this to pause or resume the music.
function setFmPlayback({ playing, positionMs }: { playing?: boolean; positionMs?: number }) {
  const fm = state.viceFm
  if (fm.status !== 'round' && fm.status !== 'buzzed' && fm.status !== 'reveal') return
  const now = Date.now()
  const nextPosition = typeof positionMs === 'number' && Number.isFinite(positionMs)
    ? Math.max(0, Math.min(positionMs, 60 * 60 * 1000))
    : currentFmPositionMs(fm.playback, now)
  fm.playback = {
    ...fm.playback,
    playing: typeof playing === 'boolean' ? playing : fm.playback.playing,
    positionMs: Math.round(nextPosition),
    setAt: now,
  }
  updateState()
}

function setFmVolume(raw: unknown) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return
  if (state.viceFm.status !== 'round' && state.viceFm.status !== 'buzzed' && state.viceFm.status !== 'reveal') return
  fmVolume = Math.max(0, Math.min(1, raw))
  state.viceFm.playback = { ...state.viceFm.playback, volume: fmVolume }
  updateState()
}

// The steps of a finale are fixed when it starts: the ones that are switched on and have something to show.
function createFinaleState(status: 'idle' | FinaleStep, winnerTeam: RoomState['finale']['winnerTeam'] = null): RoomState['finale'] {
  let steps: FinaleStep[] = ['ready', 'winner']
  const withMoles = status !== 'idle' && state.moles.inPlay && moleRegistry.size > 0
  // A crew whose mole left the room (removed by the host) has nobody to unmask: no step for it.
  const hidesMole = (team: CrewId) => withMoles && [...moleRegistry.values()].some((record) => record.hidIn === team)
  if (status !== 'idle') {
    finaleTiles = showConfig.ending.nightInNumbers ? computeNightTiles() : []
    const hasDarkLedger = showConfig.ending.darkLedger && showConfig.sequence.includes(showConfig.ending.darkFrom)
    const included: Record<FinaleStep, boolean> = {
      ready: true,
      numbers: finaleTiles.length > 0,
      accusePink: hidesMole('pink'),
      molePink: hidesMole('pink'),
      accuseCyan: hidesMole('cyan'),
      moleCyan: hidesMole('cyan'),
      bill: withMoles,
      // After the moles are unmasked (accusations and bill, when they exist) and before the take.
      sideJobs: sideJobRegistry.size > 0,
      take: hasDarkLedger,
      winner: true,
    }
    steps = FINALE_STEPS.filter((step) => included[step])
  }
  return { status, steps, moleReveals: [], accusations: [], bill: null, winnerTeam, numbers: [], takeStartedAt: null, sideJobs: [] }
}

function createEmptyFinaleState(): RoomState['finale'] {
  return createFinaleState('idle')
}

// Each finale step runs when the host moves to it. Later steps get a handler here.
const finaleStepHandlers: Record<FinaleStep, () => void> = {
  ready: () => {},
  numbers: () => {
    // The tiles appear one after the other, a short beat apart.
    clearFinaleTileTimer()
    state.finale.numbers = []
    finaleTileTimer = setInterval(() => {
      if (state.finale.status !== 'numbers' || state.finale.numbers.length >= finaleTiles.length) {
        clearFinaleTileTimer()
        return
      }
      state.finale.numbers = finaleTiles.slice(0, state.finale.numbers.length + 1)
      updateState()
    }, NUMBERS_TILE_BEAT_MS)
  },
  accusePink: () => revealAccusation('pink'),
  molePink: () => revealMole('pink'),
  accuseCyan: () => revealAccusation('cyan'),
  moleCyan: () => revealMole('cyan'),
  bill: () => settleMoles(),
  sideJobs: () => settleSideJobs(),
  take: () => {
    clearFinaleTileTimer()
    state.finale.takeStartedAt = Date.now()
  },
  winner: () => {
    clearFinaleTileTimer()
    const viceScore = getTeamScoreById('pink')
    const cityScore = getTeamScoreById('cyan')
    state.finale.winnerTeam = viceScore === cityScore
      ? 'tie'
      : viceScore > cityScore ? 'pink' : 'cyan'
  },
}

const NUMBERS_TILE_BEAT_MS = 1_600

function nextFinaleStep() {
  if (!state.showFlow.finished || state.buyIn.status === 'payout') return
  const index = state.finale.steps.indexOf(state.finale.status as FinaleStep)
  const next = state.finale.steps[index + 1]
  if (index < 0 || !next) return
  state.finale.status = next
  finaleStepHandlers[next]()
  updateState()
}

function startViceFm() {
  const teamsReady = connectedPlayersHaveTeams()
  if (
    state.quiz.status !== 'teams' ||
    state.emojiGang.status !== 'idle' ||
    !canStartSegment('fm') ||
    state.viceFm.status !== 'idle' ||
    state.viceFm.completed ||
    !teamsReady
  ) return

  clearViceFmTimer()
  state.showView = 'game'
  state.viceFm = {
    ...createEmptyViceFmState(),
    status: 'transition',
    runId: randomUUID(),
    startedAt: Date.now(),
    durationMs: viceFmTransitionMs,
  }
  if (isMini('fm')) {
    openViceFmRound(0)
    return
  }
  updateState()
  viceFmTimer = setTimeout(() => openViceFmRound(0), viceFmTransitionMs)
}

function openViceFmRound(index: number) {
  const round = viceFmRounds[index]
  if (!round) return

  clearViceFmTimer()
  applyBlackout('fm', index, viceFmDurationMs)
  state.viceFm = {
    ...state.viceFm,
    status: 'round',
    roundIndex: index,
    round: toPublicViceFmRound(round),
    startedAt: Date.now(),
    durationMs: viceFmDurationMs,
    answerCount: 0,
    revealedTitle: null,
    revealedArtist: null,
    revealAudioUrl: null,
    // Colours do not give the song away; the cover waits for the reveal.
    cover: null,
    palette: round.palette,
    results: [],
    playback: { ...state.viceFm.playback, playing: true, positionMs: 0, setAt: Date.now() },
    buzzedPlayerId: null,
    lockedPlayerIds: [],
    correctPlayerId: null,
    pointsAwarded: 0,
    expectedAnswer: `${round.title} · ${round.artist}`,
  }
  fmRemainingMs = viceFmDurationMs
  state.buzzOrder = []
  updateState()
  viceFmTimer = setTimeout(revealViceFm, viceFmDurationMs)
}

// A buzz stops the song and the clock until the host judges the answer.
function recordFmBuzz(playerId: string | undefined): FocusBuzzResult {
  const player = playerId
    ? state.players.find((candidate) => candidate.id === playerId)
    : undefined
  if (!player?.team) return { ok: false, error: 'Joueur inconnu.' }
  const fm = state.viceFm
  if (fm.lockedPlayerIds.includes(player.id)) {
    return { ok: false, error: 'Tu as déjà tenté cette chanson.' }
  }
  if (fm.status === 'buzzed' && fm.buzzedPlayerId !== player.id) {
    noteBuzz(player.id, player.team)
    updateState()
    return { ok: true }
  }
  if (fm.status !== 'round' || !fm.startedAt) {
    return { ok: false, error: 'Le buzzer est fermé.' }
  }
  const remainingMs = Math.max(0, fm.durationMs - (Date.now() - fm.startedAt))
  const elapsedMs = viceFmDurationMs - remainingMs
  if (remainingMs <= 0) {
    revealViceFm()
    return { ok: false, error: 'Le temps est écoulé.' }
  }
  if (elapsedMs > viceFmDurationMs - blackoutCutMs(player.team, 'fm', fm.roundIndex)) {
    return { ok: false, error: 'Le temps est écoulé.' }
  }
  noteBuzz(player.id, player.team)
  recordBuzzTime(player.id, elapsedMs)
  clearViceFmTimer()
  fmRemainingMs = remainingMs
  fm.status = 'buzzed'
  fm.startedAt = null
  fm.buzzedPlayerId = player.id
  setFmPlayback({ playing: false })
  return { ok: true }
}

function resolveFmCorrect() {
  const fm = state.viceFm
  if (fm.status !== 'buzzed' || !fm.buzzedPlayerId) return
  const round = viceFmRounds[fm.roundIndex]
  const player = state.players.find((candidate) => candidate.id === fm.buzzedPlayerId)
  if (!round || !player?.team) return
  const remainingRatio = viceFmDurationMs ? fmRemainingMs / viceFmDurationMs : 0
  const points = (
    showConfig.games.fm.scoring.base +
    Math.round(showConfig.games.fm.scoring.speedBonus * remainingRatio)
  ) * round.multiplier
  creditPlayer(player, points)
  feedMoleJobs('getaway-answer', player.id)
  feedSideJob('fm-right', player.id)
  fm.status = 'round'
  revealViceFm()
  fm.correctPlayerId = player.id
  fm.pointsAwarded = points
  fm.answerCount = 1
  fm.results = state.players.map((candidate) => ({
    playerId: candidate.id,
    points: candidate.id === player.id ? points : 0,
  }))
  updateState()
}

function resolveFmWrong() {
  const fm = state.viceFm
  if (fm.status !== 'buzzed' || !fm.buzzedPlayerId) return
  const wrongPlayerId = fm.buzzedPlayerId
  if (!fm.lockedPlayerIds.includes(wrongPlayerId)) {
    fm.lockedPlayerIds = [...fm.lockedPlayerIds, wrongPlayerId]
  }
  recordWrongBuzz(wrongPlayerId)
  fm.buzzedPlayerId = null
  if (state.players.every((player) => !player.team || fm.lockedPlayerIds.includes(player.id))) {
    fm.status = 'round'
    revealViceFm()
    return
  }
  fm.status = 'round'
  fm.startedAt = Date.now() - (viceFmDurationMs - fmRemainingMs)
  fm.durationMs = viceFmDurationMs
  viceFmTimer = setTimeout(revealViceFm, fmRemainingMs)
  setFmPlayback({ playing: true })
}

// Host skip or time out: show the song with nobody paid.
function revealViceFm() {
  if (state.viceFm.status !== 'round' && state.viceFm.status !== 'buzzed') return
  const round = viceFmRounds[state.viceFm.roundIndex]
  if (!round) return

  clearViceFmTimer()
  state.viceFm.status = 'reveal'
  state.viceFm.startedAt = null
  state.viceFm.buzzedPlayerId = null
  state.viceFm.answerCount = 0
  state.viceFm.revealedTitle = round.title
  state.viceFm.revealedArtist = round.artist
  state.viceFm.revealAudioUrl = round.revealAudioUrl
  state.viceFm.cover = round.coverUrl
  state.viceFm.results = state.players.map((player) => ({ playerId: player.id, points: 0 }))
  state.viceFm.playback = { ...state.viceFm.playback, playing: true, positionMs: 0, setAt: Date.now() }
  updateState()
}

function nextViceFmRound() {
  if (state.viceFm.status !== 'reveal') return
  const nextIndex = state.viceFm.roundIndex + 1
  if (nextIndex >= state.viceFm.totalRounds) {
    showViceFmScoreboard()
    return
  }
  openViceFmRound(nextIndex)
}

function showViceFmScoreboard() {
  if (
    isMini('fm') ||
    state.viceFm.status !== 'reveal' ||
    state.viceFm.roundIndex !== state.viceFm.totalRounds - 1
  ) return
  state.viceFm.status = 'scoreboard'
  state.viceFm.round = null
  state.viceFm.startedAt = null
  state.viceFm.revealAudioUrl = null
  updateState()
}

function finishViceFm() {
  const miniEnd = isMini('fm') &&
    state.viceFm.status === 'reveal' &&
    state.viceFm.roundIndex === state.viceFm.totalRounds - 1
  if (state.viceFm.status !== 'scoreboard' && !miniEnd) return
  advanceShowFlow('fm')
  state.viceFm = createEmptyViceFmState(true)
  state.showView = 'teams'
  updateState()
}

function toPublicViceFmRound(round: ViceFmRoundDefinition): PublicViceFmRound {
  return {
    id: round.publicId,
    audioUrl: round.audioUrl,
    multiplier: round.multiplier,
  }
}

function addCrewPoints(
  team: CrewId,
  points: number,
  preferredPlayerId?: string | null,
  options: { source?: PointSource; attribute?: boolean } = {},
) {
  const members = state.players.filter((player) => player.team === team)
  const target = members.find((player) => player.id === preferredPlayerId) ?? members[0]
  // Crew level money (a penalty, a bet) lands on one member but is not that player's merit.
  if (target) creditPlayer(target, points, options.source, options.attribute ?? false)
}

// ---------------------------------------------------------------------------------------------
// The moles. The registry below never goes into `state`. What leaves it:
//  - the mole's own dossier (and every other player's loyal dossier) on a private event,
//  - the host role's state (`moles.detail`),
//  - a Blackout hit (a crew and a number of seconds) and, in the finale, the reveals.
// ---------------------------------------------------------------------------------------------

const moleRegistry = new Map<string, MoleRecord>()

// The rounds a game plays tonight, for the secret jobs that need a number of them: a contract or a side
// job that asks for three targets is not dealt when Most Wanted plays two. The games with no rounds of
// this kind give 0, and no job counts rounds in them.
function roundsOfSegment(segment: SegmentId): number {
  const topic = emojiTopicForSegment(segment)
  if (topic) return emojiGangTopics[topic]?.clues.length ?? 0
  switch (segment) {
    case 'street': return streetScrambleRounds.length
    case 'price': return vicePriceRounds.length
    case 'bar': return barOuPasBarRounds.length
    case 'wanted': return mostWantedRounds.length
    case 'focus': return focusRounds.length
    case 'safe': return safeRounds.length
    case 'dye': return dyeThemes.length
    case 'fm': return viceFmRounds.length
    default: return 0
  }
}

// The same words for every refusal a loyal player can trigger: they tell nothing about the roles.
const MOLE_REFUSAL = 'Action impossible pour le moment.'

// ---------------------------------------------------------------------------------------------
// Side jobs: one per loyal player (everyone, with no moles in play), dealt the same moment the
// moles are. Secret until the finale step that shows it, which never exists without a deal.
// ---------------------------------------------------------------------------------------------

const sideJobRegistry = new Map<string, SecretJob>()

function clearSideJobs() {
  sideJobRegistry.clear()
  state.sideJobs = { detail: null }
}

function sideJobGameNames(): SideJobNames {
  return { ...moleGameNames(), fm: showConfig.games.fm.name }
}

// Dealt the moment the crews are formed, right after the moles. A player who joins later gets none.
function dealSideJobs() {
  sideJobRegistry.clear()
  if (!showConfig.sideJobs.enabled) {
    state.sideJobs = { detail: null }
    return
  }
  const eligible = state.players.filter((player) => player.team && !moleRegistry.has(player.id))
  const pool = availableSideJobTypes(showConfig.sequence, {
    crowdBetsOn: showConfig.crowdBets.enabled,
    // « Réflexes » needs a raid of the night's own: with the number of raids at zero, or no gap that can
    // take one, only the host's button starts a raid, and a job must not hang on that.
    raidsOn: raidsPlanned(raidRules(), state.moles.inPlay, showConfig.raids),
  }, roundsOfSegment)
  const names = sideJobGameNames()
  // Two players of one crew do not get the same type when another is free: tracked per crew.
  const takenByCrew: Record<CrewId, Set<JobKind>> = { pink: new Set(), cyan: new Set() }
  for (const player of eligible) {
    if (!player.team) continue
    const job = drawSideJob(player.id, pool, takenByCrew[player.team], names, randomInt)
    if (!job) continue
    sideJobRegistry.set(player.id, job)
    takenByCrew[player.team].add(job.kind as JobKind)
  }
  state.sideJobs = { detail: null }
}

function sideJobHostDetail(): SideJobHostEntry[] | null {
  if (sideJobRegistry.size === 0) return null
  const nickname = (id: string) => state.players.find((player) => player.id === id)?.nickname ?? '?'
  return [...sideJobRegistry.values()].map((job) => ({
    playerId: job.ownerId,
    nickname: nickname(job.ownerId),
    crew: state.players.find((player) => player.id === job.ownerId)?.team ?? 'pink',
    job: jobView(job),
  }))
}

// Every game event that can advance a side job comes through here.
function feedSideJob(kind: JobKind, playerId: string | null | undefined, amount = 1) {
  if (!playerId) return
  const job = sideJobRegistry.get(playerId)
  if (!job) return
  feedJobs([job], kind, playerId, amount)
  emitDossierTo(playerId)
}

function moleGameNames(): GameNames {
  return {
    wanted: showConfig.games.wanted.name,
    price: showConfig.games.price.name,
    safe: showConfig.games.safe.name,
    dye: showConfig.games.dye.name,
    bar: showConfig.games.bar.name,
  }
}

function clearMoles() {
  moleRegistry.clear()
  resetSteps()
  state.moles = { inPlay: false, reason: null, detail: null, report: null }
  state.blackout = null
  clearSideJobs()
  emitDossiers()
  emitBallots()
}

// One mole per crew, dealt when crews are formed. A player who joins later is loyal.
function dealMoles() {
  moleRegistry.clear()
  resetSteps()
  state.blackout = null
  const settings = showConfig.moles
  const crews: Record<CrewId, Player[]> = {
    pink: state.players.filter((player) => player.team === 'pink'),
    cyan: state.players.filter((player) => player.team === 'cyan'),
  }
  let reason: string | null = null
  if (!settings.enabled) reason = 'Les taupes sont désactivées dans les réglages.'
  else if (crews.pink.length < 3 || crews.cyan.length < 3) reason = 'Il faut au moins trois joueurs dans chaque crew.'
  if (!reason) {
    for (const team of ['pink', 'cyan'] as const) {
      const mole = crews[team][randomInt(crews[team].length)]!
      moleRegistry.set(mole.id, {
        playerId: mole.id,
        hidIn: team,
        realCrew: team === 'pink' ? 'cyan' : 'pink',
        jobs: drawContracts(mole.id, showConfig.sequence, settings.accusationBefore, moleGameNames(), randomInt, roundsOfSegment),
        blackout: { state: 'ready', evidence: null },
        locked: false,
      })
    }
  }
  state.moles = { inPlay: moleRegistry.size > 0, reason, detail: null, report: null }
  dealSideJobs()
  emitDossiers()
  emitBallots()
}

function dossierFor(playerId: string | undefined): Dossier | null {
  const player = playerId ? state.players.find((candidate) => candidate.id === playerId) : undefined
  if (!player?.team) return null
  const sideJob = sideJobRegistry.get(player.id)
  if (!state.moles.inPlay) {
    // With no mole dealt at all, a loyal dossier still exists if a side job was.
    return sideJob ? { role: 'loyal', crew: player.team, sideJob: jobView(sideJob), sideJobPoints: showConfig.sideJobs.points } : null
  }
  const record = moleRegistry.get(player.id)
  const cover = coverOf.get(player.id)
  const mission = missionJobs.find((job) => job.ownerId === player.id)
  // Before the accusation is sealed a loyal dossier is a role and a crew, nothing else.
  const afterAccusation = cover
    ? { cover, mission: mission ? jobView(mission) : null, missionPoints: showConfig.moles.missionPoints }
    : {}
  if (!record) {
    return {
      role: 'loyal',
      crew: player.team,
      ...afterAccusation,
      ...(sideJob ? { sideJob: jobView(sideJob), sideJobPoints: showConfig.sideJobs.points } : {}),
    }
  }
  return {
    role: 'mole',
    crew: record.hidIn,
    realCrew: record.realCrew,
    jobs: record.jobs.map(jobView),
    blackout: record.locked && record.blackout.state !== 'used' ? 'locked' : record.blackout.state,
    contractPoints: showConfig.moles.contractPoints,
    bonusPoints: showConfig.moles.bonusPoints,
    blackoutSeconds: showConfig.moles.blackoutSeconds,
    ...afterAccusation,
    ...(cover ? { locked: record.locked } : {}),
  }
}

function jobView({ id, title, text, goal, progress, done, locked }: SecretJob): MoleJobView {
  return { id, title, text, goal, progress, done, locked }
}

function emitDossierTo(playerId: string) {
  const dossier = dossierFor(playerId)
  for (const socketId of playerSocketIds.get(playerId) ?? []) {
    for (const io of playerIos) io.sockets.sockets.get(socketId)?.emit('player:dossier', dossier)
  }
}

function emitDossiers() {
  for (const player of state.players) emitDossierTo(player.id)
}

function moleHostDetail(): MoleHostEntry[] | null {
  if (!state.moles.inPlay) return null
  const nickname = (id: string) => state.players.find((player) => player.id === id)?.nickname ?? '?'
  return [...moleRegistry.values()].map((record) => ({
    cover: coverOf.get(record.playerId) ?? null,
    locked: record.locked,
    votesReceived: stepRounds.filter((round) => round.kind === 'vote').map((round) => round.ballots.filter((ballot) => ballot.to === record.playerId).length),
    mission: (() => { const job = missionJobs.find((candidate) => candidate.ownerId === record.playerId); return job ? jobView(job) : null })(),
    playerId: record.playerId,
    nickname: nickname(record.playerId),
    hidIn: record.hidIn,
    realCrew: record.realCrew,
    jobs: record.jobs.map((job) => ({ ...jobView(job), evidence: job.evidence })),
    blackout: record.locked && record.blackout.state !== 'used' ? 'locked' : record.blackout.state,
    blackoutEvidence: record.blackout.evidence,
  }))
}

// Every game event that can advance a secret job comes through here.
function feedMoleJobs(kind: JobKind, playerId: string | null | undefined, amount = 1) {
  if (!playerId) return
  const record = moleRegistry.get(playerId)
  if (record) feedJobs(record.jobs, kind, playerId, amount)
  feedJobs(missionJobs, kind, playerId, amount)
  if (record || missionJobs.some((job) => job.ownerId === playerId)) emitDossierTo(playerId)
}

function armBlackout(playerId: string | undefined): ArmBlackoutResult {
  const record = playerId ? moleRegistry.get(playerId) : undefined
  if (!record || !state.moles.inPlay) return { ok: false, error: MOLE_REFUSAL }
  if (record.locked && record.blackout.state !== 'used') return { ok: false, error: 'Ta couverture est grillée : la carte est verrouillée.' }
  if (record.blackout.state === 'used') return { ok: false, error: 'La carte est déjà utilisée.' }
  if (record.blackout.state === 'armed') return { ok: false, error: 'La carte est déjà armée.' }
  record.blackout.state = 'armed'
  emitDossierTo(record.playerId)
  // The host role's state shows the card as armed. Nothing else changes for anyone.
  updateState()
  return { ok: true }
}

// Called when a round of a supported game opens. If a card is armed for a crew that is on a clock,
// it fires: that crew loses seconds on this round (never more than half of it). Returns the
// milliseconds cut. `onlyTeam` limits the hit to the crew whose turn it is.
function applyBlackout(segment: SegmentId, roundIndex: number, durationMs: number, onlyTeam?: CrewId): number {
  state.blackout = null
  for (const record of moleRegistry.values()) {
    if (record.blackout.state !== 'armed' || record.locked) continue
    if (onlyTeam && record.hidIn !== onlyTeam) continue
    const cutMs = Math.min(showConfig.moles.blackoutSeconds * 1000, Math.floor(durationMs / 2))
    if (cutMs <= 0) continue
    record.blackout = {
      state: 'used',
      usedAt: Date.now(),
      evidence: `Le signal du crew a été coupé pendant ${showConfig.games[gameKeyForSegment(segment)].name}.`,
    }
    state.blackout = { team: record.hidIn, seconds: cutMs / 1000, segment, roundIndex }
    emitDossierTo(record.playerId)
    return cutMs
  }
  return 0
}

// Milliseconds a crew lost on the round that is running, or 0.
function blackoutCutMs(team: CrewId | null, segment: SegmentId, roundIndex: number): number {
  const hit = state.blackout
  if (!hit || !team || hit.team !== team || hit.segment !== segment || hit.roundIndex !== roundIndex) return 0
  return Math.round(hit.seconds * 1000)
}

function revealMole(team: CrewId) {
  const record = [...moleRegistry.values()].find((candidate) => candidate.hidIn === team)
  if (!record) return
  const player = state.players.find((candidate) => candidate.id === record.playerId)
  if (!player) return
  const settlement = settleMole(record, showConfig.moles.contractPoints, showConfig.moles.bonusPoints)
  const verdict: AccusationVerdict = accusationOutcomes?.[record.hidIn].verdict ?? 'none'
  const mission = missionJobs.find((job) => job.ownerId === record.playerId)
  const reveal: MoleReveal = {
    playerId: player.id,
    nickname: player.nickname,
    avatar: player.avatar,
    hidIn: record.hidIn,
    realCrew: record.realCrew,
    contracts: record.jobs.map((job) => ({ title: job.title, done: job.done })),
    blackoutUsed: record.blackout.state === 'used',
    moved: settlement.moved,
    bonus: settlement.bonus,
    verdict,
    title: verdict === 'right' ? 'burned' : 'ghost',
    votes: stepRounds.filter((round) => round.kind === 'vote').map((round) => round.ballots.filter((ballot) => ballot.to === record.playerId).length),
    mission: mission
      ? { text: mission.text, goal: mission.goal, progress: mission.progress, done: mission.done, points: showConfig.moles.missionPoints }
      : null,
  }
  state.finale.moleReveals = [...state.finale.moleReveals, reveal]
}

// Beat one of a crew's reveal: who it accused, or that nobody was arrested.
function revealAccusation(team: CrewId) {
  const accusedId = accusationOutcomes?.[team].accused ?? null
  const accused = accusedId ? state.players.find((player) => player.id === accusedId) : undefined
  const reveal: AccusationReveal = {
    team,
    accused: accused ? { playerId: accused.id, nickname: accused.nickname, avatar: accused.avatar } : null,
  }
  state.finale.accusations = [...state.finale.accusations, reveal]
}

// The money moves here and nowhere else.
function settleMoles() {
  const settlements = [...moleRegistry.values()].map((record) =>
    settleMole(record, showConfig.moles.contractPoints, showConfig.moles.bonusPoints))
  const verdicts: Record<CrewId, AccusationVerdict> = {
    pink: accusationOutcomes?.pink.verdict ?? 'none',
    cyan: accusationOutcomes?.cyan.verdict ?? 'none',
  }
  // The mission of a crew's accusation belongs to the player it concerns: the caught mole, or the loyal one accused wrongly.
  const missionDone = { pink: false, cyan: false } as Record<CrewId, boolean>
  for (const team of ['pink', 'cyan'] as const) {
    const outcome = accusationOutcomes?.[team]
    const job = missionJobs.find((candidate) => candidate.ownerId === outcome?.accused)
    missionDone[team] = Boolean(job?.done) && outcome?.verdict !== 'none'
  }
  const bill = computeBill(settlements, verdicts, missionDone, showConfig.moles.accusationPoints, showConfig.moles.missionPoints)
  for (const team of ['pink', 'cyan'] as const) {
    if (bill[team].net !== 0) addCrewPoints(team, bill[team].net, null, { attribute: false })
  }
  state.finale.bill = bill
}

// The money moves here and nowhere else: a done side job pays its owner's crew, exactly once.
function settleSideJobs() {
  const reveals: SideJobReveal[] = []
  for (const job of sideJobRegistry.values()) {
    const player = state.players.find((candidate) => candidate.id === job.ownerId)
    if (!player?.team) continue
    const moved = job.done ? showConfig.sideJobs.points : 0
    if (moved > 0) creditPlayer(player, moved, undefined, false)
    reveals.push({
      playerId: player.id,
      nickname: player.nickname,
      avatar: player.avatar,
      crew: player.team,
      title: job.title,
      done: job.done,
      moved,
    })
  }
  state.finale.sideJobs = reveals
}

// ---------------------------------------------------------------------------------------------
// Between-games steps: the suspicion votes and the final accusation. One field in the state says
// which step is due or on. Ballots, the accused, verdicts, covers, locks and missions stay in the
// variables below; the TV and the phones only ever get counts until the finale shows the rest.
// ---------------------------------------------------------------------------------------------

type StepRound = { kind: StepKind; ballots: Array<{ from: string; to: string }> }
type AccusationOutcome = { accused: string | null; verdict: AccusationVerdict }

const stepBallots = new Map<string, string>()
let stepRounds: StepRound[] = []
let accusationOutcomes: Record<CrewId, AccusationOutcome> | null = null
const coverOf = new Map<string, DossierCover>()
let missionJobs: SecretJob[] = []
let stepTimer: ReturnType<typeof setTimeout> | undefined
const BALLOT_REFUSAL = 'Vote impossible pour le moment.'

function resetSteps() {
  if (stepTimer) clearTimeout(stepTimer)
  stepTimer = undefined
  stopRaid()
  stepBallots.clear()
  stepRounds = []
  accusationOutcomes = null
  coverOf.clear()
  missionJobs = []
  state.step = null
}

function votedCounts(): NonNullable<RoomState['step']>['voted'] {
  // A player who voted and then lost their connection still counts, so the count never exceeds the total.
  const count = (team: CrewId) => ({
    count: state.players.filter((player) => player.team === team && stepBallots.has(player.id)).length,
    of: state.players.filter((player) => player.team === team && (player.connected || stepBallots.has(player.id))).length,
  })
  return { pink: count('pink'), cyan: count('cyan') }
}

// The true sentences stored for the mole hiding in each crew, in the order they happened.
function currentEvidence(): Record<CrewId, string[]> {
  const lines = (team: CrewId) => {
    const record = [...moleRegistry.values()].find((candidate) => candidate.hidIn === team)
    if (!record) return []
    const entries: Array<{ at: number; text: string }> = []
    for (const job of record.jobs) if (job.done && job.evidence) entries.push({ at: job.doneAt ?? 0, text: job.evidence })
    if (record.blackout.state === 'used' && record.blackout.evidence) entries.push({ at: record.blackout.usedAt ?? 0, text: record.blackout.evidence })
    return entries.sort((a, b) => a.at - b.at).map((entry) => entry.text)
  }
  return { pink: lines('pink'), cyan: lines('cyan') }
}

function dossierStepFor(kind: StepKind): NonNullable<RoomState['step']> {
  return {
    kind,
    phase: 'due',
    evidence: null,
    startedAt: null,
    durationMs: showConfig.moles.voteSeconds * 1000,
    voted: votedCounts(),
  }
}

function ballotStateFor(playerId: string): BallotState | null {
  const step = state.step
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (!step || step.kind === 'raid' || step.phase !== 'vote' || !player?.team) return null
  return { kind: step.kind, sealed: stepBallots.has(playerId) }
}

function emitBallotTo(playerId: string) {
  const ballot = ballotStateFor(playerId)
  for (const socketId of playerSocketIds.get(playerId) ?? []) {
    for (const io of playerIos) io.sockets.sockets.get(socketId)?.emit('player:ballot', ballot)
  }
}

function emitBallots() {
  for (const player of state.players) emitBallotTo(player.id)
}

function startStep() {
  const step = state.step
  if (!step || step.kind === 'raid' || step.phase !== 'due' || state.buyIn.status === 'payout') return
  step.phase = 'evidence'
  step.evidence = currentEvidence()
  stepBallots.clear()
  step.voted = votedCounts()
  updateState()
}

function openStepVote() {
  const step = state.step
  if (!step || step.kind === 'raid' || step.phase !== 'evidence') return
  step.phase = 'vote'
  step.startedAt = Date.now()
  step.durationMs = showConfig.moles.voteSeconds * 1000
  stepBallots.clear()
  step.voted = votedCounts()
  stepTimer = setTimeout(sealStep, step.durationMs)
  updateState()
  emitBallots()
}

function castBallot(playerId: string | undefined, rawTarget: unknown): BallotResult {
  const step = state.step
  const player = playerId ? state.players.find((candidate) => candidate.id === playerId) : undefined
  if (!step || step.phase !== 'vote' || !player?.team) return { ok: false, error: BALLOT_REFUSAL }
  if (typeof rawTarget !== 'string') return { ok: false, error: BALLOT_REFUSAL }
  const target = state.players.find((candidate) => candidate.id === rawTarget)
  if (!target || target.id === player.id || target.team !== player.team) return { ok: false, error: BALLOT_REFUSAL }
  if (stepBallots.has(player.id)) return { ok: false, error: 'Ton vote est déjà scellé.' }
  stepBallots.set(player.id, target.id)
  step.voted = votedCounts()
  emitBallotTo(player.id)
  updateState()
  // Every connected player of both crews has voted: the vote closes by itself.
  if (state.players.filter((candidate) => candidate.connected && candidate.team).every((candidate) => stepBallots.has(candidate.id))) {
    sealStep()
  }
  return { ok: true }
}

function sealStep() {
  const step = state.step
  if (!step || step.kind === 'raid' || step.phase !== 'vote') return
  if (stepTimer) clearTimeout(stepTimer)
  stepTimer = undefined
  const ballots = [...stepBallots].map(([from, to]) => ({ from, to }))
  stepRounds.push({ kind: step.kind, ballots })
  step.phase = 'sealed'
  step.startedAt = null
  stepBallots.clear()
  step.voted = votedCounts()
  if (step.kind === 'accusation') sealAccusation(ballots)
  updateState()
  emitBallots()
}

function missionApplies(): boolean {
  const { sequence, moles } = showConfig
  const fmAt = sequence.indexOf('fm')
  return fmAt >= 0 && fmAt >= sequence.indexOf(moles.accusationBefore)
}

// The accusation is sealed: work out who was accused and the verdicts, lock the caught moles, give the
// missions, and send every player their dossier line in the same turn.
function sealAccusation(ballots: Array<{ from: string; to: string }>) {
  const outcomes = {} as Record<CrewId, AccusationOutcome>
  for (const team of ['pink', 'cyan'] as const) {
    const members = state.players.filter((player) => player.team === team).map((player) => player.id)
    const own = ballots.filter((ballot) => members.includes(ballot.from))
    const accused = accusedOf(own, members)
    const record = [...moleRegistry.values()].find((candidate) => candidate.hidIn === team)
    outcomes[team] = { accused, verdict: verdictFor(accused, record?.playerId ?? null) }
  }
  accusationOutcomes = outcomes
  const fmName = showConfig.games.fm.name
  // Never more right answers than Vice FM plays rounds tonight: as a mini event it plays as few as one.
  const goal = Math.max(1, Math.min(showConfig.moles.missionGoal, viceFmRounds.length))
  const answers = goal > 1 ? `${goal} bonnes réponses` : 'une bonne réponse'
  const give = (ownerId: string, kind: 'burned' | 'prove') => {
    if (!missionApplies()) return
    const points = formatMoney(showConfig.moles.missionPoints)
    missionJobs.push({
      id: `${ownerId}:mission`,
      ownerId,
      kind: 'getaway-answer',
      title: kind === 'burned' ? 'Agent grillé' : 'Prouve-toi',
      text: kind === 'burned'
        ? `Donne ${answers} dans ${fmName} : ${points} reviennent à ton vrai crew.`
        : `Donne ${answers} dans ${fmName} : ${points} reviennent à ton crew.`,
      goal,
      progress: 0,
      done: false,
      doneAt: null,
      locked: false,
      evidence: null,
      evidenceText: '',
    })
  }
  coverOf.clear()
  for (const record of moleRegistry.values()) {
    if (outcomes[record.hidIn].verdict === 'right') {
      record.locked = true
      for (const job of record.jobs) if (!job.done) job.locked = true
      give(record.playerId, 'burned')
    }
  }
  for (const player of state.players) {
    if (!player.team) continue
    const record = moleRegistry.get(player.id)
    const outcome = outcomes[player.team]
    if (record) {
      coverOf.set(player.id, outcome.verdict === 'right' ? 'burned' : 'holds')
    } else if (outcome.verdict === 'wrong' && outcome.accused === player.id) {
      coverOf.set(player.id, 'wrongly-accused')
      give(player.id, 'prove')
    } else {
      coverOf.set(player.id, 'clear')
    }
  }
  emitDossiers()
}

function finishStep() {
  const step = state.step
  if (!step || step.kind === 'raid' || step.phase === 'due' || step.phase === 'vote') return
  state.step = null
  updateState()
}

// Skipping records nothing: ballots are dropped, and an accusation that did not seal means no arrest.
function skipStep() {
  const step = state.step
  if (!step) return
  // Cancelling a raid: nobody pays. Once the result is out the fine is paid, and the step ends by itself.
  if (step.kind === 'raid') {
    if (step.phase === 'result') return
    stopRaid()
    state.step = null
    updateState()
    emitRaidCards()
    return
  }
  if (step.phase !== 'sealed') {
    if (stepTimer) clearTimeout(stepTimer)
    stepTimer = undefined
    stepBallots.clear()
  }
  state.step = null
  updateState()
  emitBallots()
}

function moleReport(): MoleReport | null {
  if (!state.moles.inPlay) return null
  const name = (id: string | null) => (id ? state.players.find((player) => player.id === id)?.nickname ?? '?' : null)
  return {
    rounds: stepRounds.map((round) => ({
      kind: round.kind,
      ballots: round.ballots.map((ballot) => ({ from: name(ballot.from)!, to: name(ballot.to)! })),
    })),
    accusations: accusationOutcomes
      ? {
        pink: { accused: name(accusationOutcomes.pink.accused), verdict: accusationOutcomes.pink.verdict },
        cyan: { accused: name(accusationOutcomes.cyan.accused), verdict: accusationOutcomes.cyan.verdict },
      }
      : null,
    missions: missionJobs.map((job) => ({ owner: name(job.ownerId)!, text: job.text, progress: job.progress, goal: job.goal, done: job.done })),
  }
}

// Test jumps: crews formed, moles dealt, one contract done per mole so that the evidence shows.
function startTestStep(kind: StepKind) {
  const sequence = showConfig.sequence
  const target = kind === 'accusation'
    ? showConfig.moles.accusationBefore
    : sequence[Math.max(1, sequence.indexOf(showConfig.moles.voteAfter[0] ?? sequence[1]!) + 1)] ?? sequence[1]!
  resetShowState(target)
  if (!state.moles.inPlay) return
  for (const record of moleRegistry.values()) {
    const job = record.jobs[0]
    if (job) {
      job.progress = job.goal
      job.done = true
      job.doneAt = Date.now()
      job.evidence = job.evidenceText
    }
  }
  state.step = dossierStepFor(kind)
  startStep()
  emitDossiers()
}

// ---------------------------------------------------------------------------------------------
// Night in numbers. The collector is fed by the events the server already handles and stays on the
// server until the finale step that shows it.
// ---------------------------------------------------------------------------------------------

type GameKey = keyof RoomState['settings']['beats']
// `crowdBet` is the source of the money the crowd bets move.
type PointSource = GameKey | 'crowdBet' | 'raid'

type NightStats = {
  fastestBuzz: { playerId: string; ms: number } | null
  earned: Map<string, number>
  biggestLoss: { team: CrewId; points: number; source: PointSource } | null
  wrongBuzzes: Map<string, number>
  dyeCaught: Map<string, number>
  bluff: { insiderId: string; deciderId: string; duel: number } | null
  anyInsiderWin: { insiderId: string; deciderId: string; duel: number } | null
  quizTop: { playerId: string; score: number } | null
  bestGuide: { playerId: string; words: number } | null
  fastestSafe: { team: CrewId; ms: number } | null
  alibiPairs: Map<string, number>
}

function createNightStats(): NightStats {
  return {
    fastestBuzz: null,
    earned: new Map(),
    biggestLoss: null,
    wrongBuzzes: new Map(),
    dyeCaught: new Map(),
    bluff: null,
    anyInsiderWin: null,
    quizTop: null,
    bestGuide: null,
    fastestSafe: null,
    alibiPairs: new Map(),
  }
}

let nightStats = createNightStats()
let finaleTiles: NightTile[] = []
let finaleTileTimer: ReturnType<typeof setInterval> | undefined

function resetNightStats() {
  clearMoles()
  usedTips.clear()
  darkBaseline = null
  nightStats = createNightStats()
  finaleTiles = []
  clearFinaleTileTimer()
}

function clearFinaleTileTimer() {
  if (finaleTileTimer) clearInterval(finaleTileTimer)
  finaleTileTimer = undefined
}

function gameKeyForSegment(segment: string): GameKey {
  return (segment.startsWith('emoji-') ? 'emoji' : segment) as GameKey
}

// Every change of a crew's money goes through here, so the totals and the stats cannot drift apart.
function creditPlayer(player: Player, points: number, source?: PointSource, attribute = true) {
  if (!points) return
  player.teamScore += points
  if (points > 0 && attribute) {
    nightStats.earned.set(player.id, (nightStats.earned.get(player.id) ?? 0) + points)
  }
  if (points < 0 && player.team) {
    const loss = nightStats.biggestLoss
    if (!loss || points < loss.points) {
      nightStats.biggestLoss = {
        team: player.team,
        points,
        source: source ?? gameKeyForSegment(state.showFlow.currentSegment),
      }
    }
  }
}

function recordBuzzTime(playerId: string, ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return
  if (!nightStats.fastestBuzz || ms < nightStats.fastestBuzz.ms) nightStats.fastestBuzz = { playerId, ms }
}

function recordWrongBuzz(playerId: string) {
  feedMoleJobs('false-start', playerId)
  nightStats.wrongBuzzes.set(playerId, (nightStats.wrongBuzzes.get(playerId) ?? 0) + 1)
}

function recordDyeCaught(playerId: string | null) {
  feedMoleJobs('booby-bag', playerId)
  if (playerId) nightStats.dyeCaught.set(playerId, (nightStats.dyeCaught.get(playerId) ?? 0) + 1)
}

function recordSwitchResult(moneyHolderId: string, insiderStartedWithMoney: boolean, insiderEndedWithMoney: boolean) {
  const insiderId = state.theSwitch.insiderId
  const deciderId = state.theSwitch.deciderId
  if (!insiderId || !deciderId || !insiderEndedWithMoney || moneyHolderId !== insiderId) return
  const entry = { insiderId, deciderId, duel: state.theSwitch.roundIndex + 1 }
  // A real bluff: the insider had the empty bag and still left with the money.
  if (!insiderStartedWithMoney && !nightStats.bluff) nightStats.bluff = entry
  if (!nightStats.anyInsiderWin) nightStats.anyInsiderWin = entry
}

function recordQuizTop(playerId: string | undefined) {
  const player = playerId ? state.players.find((candidate) => candidate.id === playerId) : undefined
  if (player && player.quizScore > 0) nightStats.quizTop = { playerId: player.id, score: player.quizScore }
}

function recordHeistTurn(guideId: string | null, words: number) {
  if (!guideId || words <= 0) return
  if (!nightStats.bestGuide || words > nightStats.bestGuide.words) nightStats.bestGuide = { playerId: guideId, words }
}

function recordSafeOpening(team: CrewId, ms: number) {
  if (!nightStats.fastestSafe || ms < nightStats.fastestSafe.ms) nightStats.fastestSafe = { team, ms }
}

function recordAlibiMatch(suspectIds: string[]) {
  if (suspectIds.length < 2) return
  const key = [...suspectIds].sort().join('|')
  nightStats.alibiPairs.set(key, (nightStats.alibiPairs.get(key) ?? 0) + 1)
}

function topEntry(map: Map<string, number>): { id: string; value: number } | null {
  let best: { id: string; value: number } | null = null
  // Ties go to whoever got there first: Map keeps insertion order and only a strictly bigger value wins.
  for (const [id, value] of map) {
    if (!best || value > best.value) best = { id, value }
  }
  return best
}

const MAX_NIGHT_TILES = 8

function computeNightTiles(): NightTile[] {
  const nickname = (id: string) => state.players.find((player) => player.id === id)?.nickname ?? '?'
  const crewName = (team: CrewId) => `${showConfig.labels.crew} ${showConfig.teams[team].name}`
  const gameName = (key: PointSource) => key === 'crowdBet' ? 'Paris du public' : key === 'raid' ? 'Descente de police' : showConfig.games[key].name
  const tiles: NightTile[] = []
  const add = (tile: NightTile) => tiles.push(tile)

  if (nightStats.fastestBuzz) {
    add({ id: 'fastest-buzz', label: 'Gâchette la plus rapide', who: nickname(nightStats.fastestBuzz.playerId), kind: 'time', value: nightStats.fastestBuzz.ms, detail: null })
  }
  const richest = topEntry(nightStats.earned)
  if (richest && richest.value > 0) {
    add({ id: 'richest', label: 'Plus gros butin', who: nickname(richest.id), kind: 'money', value: richest.value, detail: null })
  }
  if (nightStats.biggestLoss) {
    add({ id: 'biggest-loss', label: 'Plus grosse perte', who: crewName(nightStats.biggestLoss.team), kind: 'money', value: nightStats.biggestLoss.points, detail: gameName(nightStats.biggestLoss.source) })
  }
  const bluff = nightStats.bluff ?? nightStats.anyInsiderWin
  if (bluff) {
    add({ id: 'best-bluff', label: 'Meilleur bluff', who: nickname(bluff.insiderId), kind: 'duel', value: bluff.duel, detail: `face à ${nickname(bluff.deciderId)}` })
  }
  if (nightStats.quizTop) {
    add({ id: 'quiz-brain', label: 'Cerveau du quiz', who: nickname(nightStats.quizTop.playerId), kind: 'points', value: nightStats.quizTop.score, detail: null })
  }
  const wrong = topEntry(nightStats.wrongBuzzes)
  if (wrong) add({ id: 'empty-buzz', label: 'Buzz dans le vide', who: nickname(wrong.id), kind: 'count', value: wrong.value, detail: null })
  const caught = topEntry(nightStats.dyeCaught)
  if (caught) add({ id: 'red-hand', label: 'Main rouge', who: nickname(caught.id), kind: 'count', value: caught.value, detail: null })
  if (nightStats.bestGuide) {
    add({ id: 'best-guide', label: 'Meilleur guide', who: nickname(nightStats.bestGuide.playerId), kind: 'count', value: nightStats.bestGuide.words, detail: 'mots en une manche' })
  }
  if (nightStats.fastestSafe) {
    add({ id: 'safe-cracker', label: 'Perceur de coffre', who: crewName(nightStats.fastestSafe.team), kind: 'crewTime', value: nightStats.fastestSafe.ms, detail: null })
  }
  const pair = topEntry(nightStats.alibiPairs)
  if (pair) {
    const names = pair.id.split('|').map(nickname)
    add({ id: 'alibi', label: 'Alibi en béton', who: names.join(' et '), kind: 'count', value: pair.value, detail: 'versions qui collent' })
  }
  return tiles.slice(0, MAX_NIGHT_TILES)
}

// ---------------------------------------------------------------------------------------------
// Crowd bets. In a duel the players who are not in it may bet once on how it ends. Who bet what stays
// in `crowdPicks` until the result; the public state carries counts only, and a player's own bet
// reaches that player alone. The money goes to the bettor, so it counts for the crew and the stats.
// ---------------------------------------------------------------------------------------------

const crowdPicks = new Map<string, CrowdBetChoice>()

function createEmptyCrowdBet(): CrowdBetState {
  return {
    kind: null,
    phase: 'idle',
    startedAt: null,
    durationMs: 0,
    stake: showConfig.crowdBets.stakePoints,
    placed: 0,
    of: 0,
    result: null,
  }
}

function crowdBetChoices(kind: CrowdBetKind): CrowdBetChoice[] {
  return kind === 'switch' ? ['insider', 'decider'] : ['holds', 'falls']
}

function crowdBetDuelIds(kind: CrowdBetKind): string[] {
  if (kind === 'switch') {
    return [state.theSwitch.insiderId, state.theSwitch.deciderId].filter((id): id is string => Boolean(id))
  }
  return state.alibi.suspectIds
}

function mayBet(player: Player, kind: CrowdBetKind): boolean {
  return Boolean(player.team) && !crowdBetDuelIds(kind).includes(player.id)
}

function refreshCrowdBetCounts() {
  const bet = state.crowdBet
  if (bet.phase !== 'open' || !bet.kind) return
  const kind = bet.kind
  bet.placed = crowdPicks.size
  // A player who bet and then lost their connection still counts, so the count never exceeds the total.
  bet.of = state.players.filter((player) => mayBet(player, kind) && (player.connected || crowdPicks.has(player.id))).length
}

function toCrowdBetState(): CrowdBetState {
  const bet = state.crowdBet
  return {
    ...bet,
    result: bet.result
      ? { ...bet.result, picks: bet.result.picks.map((pick) => ({ ...pick })), delta: { ...bet.result.delta } }
      : null,
  }
}

function crowdBetCardFor(playerId: string): CrowdBetCard | null {
  const bet = state.crowdBet
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (bet.phase !== 'open' || !bet.kind || !player || !mayBet(player, bet.kind)) return null
  return { kind: bet.kind, picked: crowdPicks.get(playerId) ?? null }
}

function emitCrowdBetTo(playerId: string) {
  const card = crowdBetCardFor(playerId)
  for (const socketId of playerSocketIds.get(playerId) ?? []) {
    for (const io of playerIos) io.sockets.sockets.get(socketId)?.emit('player:crowd-bet', card)
  }
}

function emitCrowdBets() {
  for (const player of state.players) emitCrowdBetTo(player.id)
}

function openCrowdBet(kind: CrowdBetKind, startedAt: number, durationMs: number) {
  crowdPicks.clear()
  state.crowdBet = { ...createEmptyCrowdBet(), kind, phase: showConfig.crowdBets.enabled ? 'open' : 'idle', startedAt, durationMs }
  if (!showConfig.crowdBets.enabled) state.crowdBet = createEmptyCrowdBet()
  refreshCrowdBetCounts()
  emitCrowdBets()
}

// The window ends (the decision opens, the first question opens). The picks wait for the result.
function closeCrowdBet() {
  if (state.crowdBet.phase !== 'open') return
  state.crowdBet = { ...state.crowdBet, phase: 'closed', startedAt: null }
  emitCrowdBets()
}

function resetCrowdBet() {
  crowdPicks.clear()
  state.crowdBet = createEmptyCrowdBet()
  emitCrowdBets()
}

function placeCrowdBet(playerId: string | undefined, rawChoice: unknown): CrowdBetPlaceResult {
  const bet = state.crowdBet
  const player = playerId ? state.players.find((candidate) => candidate.id === playerId) : undefined
  if (!player?.connected) return { ok: false, error: 'Joueur inconnu.' }
  if (!showConfig.crowdBets.enabled || bet.phase !== 'open' || !bet.kind) {
    return { ok: false, error: 'Les paris ne sont pas ouverts.' }
  }
  if (!player.team) return { ok: false, error: 'Rejoins un crew pour parier.' }
  if (crowdBetDuelIds(bet.kind).includes(player.id)) return { ok: false, error: 'Tu joues ce duel : pas de pari.' }
  if (typeof rawChoice !== 'string' || !(crowdBetChoices(bet.kind) as string[]).includes(rawChoice)) {
    return { ok: false, error: 'Choix invalide.' }
  }
  if (crowdPicks.has(player.id)) return { ok: false, error: 'Ton pari est déjà placé.' }
  const choice = rawChoice as CrowdBetChoice
  crowdPicks.set(player.id, choice)
  emitCrowdBetTo(player.id)
  updateState()
  return { ok: true, choice }
}

// The duel is decided: right bets add the stake to the bettor's crew, wrong ones take it. No bet, no change.
function settleCrowdBet(truth: CrowdBetChoice) {
  const bet = state.crowdBet
  if (!bet.kind || (bet.phase !== 'open' && bet.phase !== 'closed')) return
  const stake = showConfig.crowdBets.stakePoints
  const picks: Array<{ playerId: string; choice: CrowdBetChoice }> = []
  const delta: Record<CrewId, number> = { pink: 0, cyan: 0 }
  for (const [playerId, choice] of crowdPicks) {
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (!player?.team) continue
    const won = choice === truth
    const change = won ? stake : -stake
    creditPlayer(player, change, 'crowdBet')
    if (won) feedSideJob('crowd-bet-won', player.id)
    delta[player.team] += change
    picks.push({ playerId, choice })
  }
  crowdPicks.clear()
  state.crowdBet = picks.length === 0
    ? { ...createEmptyCrowdBet(), kind: bet.kind, phase: 'closed' }
    : { ...bet, phase: 'result', startedAt: null, placed: picks.length, result: { truth, picks, delta } }
  emitCrowdBets()
}

// ---------------------------------------------------------------------------------------------
// Police raids. A raid is a between-games step on the same mechanism as the votes. While it is due only the
// host role sees it: the public state carries no step. Which gaps will get one stays on the server.
// ---------------------------------------------------------------------------------------------

let raidGapsDrawn = new Set<SegmentId>()
const raidTouches = new Map<string, number>()
let raidTimer: ReturnType<typeof setTimeout> | undefined
const RAID_REFUSAL = 'Action impossible pour le moment.'
const RAID_RESULT_MS = 6_000

// The step as a view may see it: a due raid exists for the host role only.
function stepFor(hostRole: boolean): RoomState['step'] {
  const step = state.step
  if (!step) return null
  if (!hostRole && step.kind === 'raid' && step.phase === 'due') return null
  return { ...step, voted: { pink: { ...step.voted.pink }, cyan: { ...step.voted.cyan } }, ...(step.raid ? { raid: { ...step.raid } } : {}) }
}

function raidPlayers(): Player[] {
  // A player who touched and then lost their connection still counts, so the count never exceeds the total.
  return state.players.filter((player) => player.team && (player.connected || raidTouches.has(player.id)))
}

function connectedCrewPlayers(): Player[] {
  return state.players.filter((player) => player.connected && player.team)
}

function raidCounts(): NonNullable<RoomState['step']>['voted'] {
  const count = (team: CrewId) => {
    const members = raidPlayers().filter((player) => player.team === team)
    return { count: members.filter((player) => raidTouches.has(player.id)).length, of: members.length }
  }
  return { pink: count('pink'), cyan: count('cyan') }
}

function raidStep(phase: 'due' | 'on' | 'result'): NonNullable<RoomState['step']> {
  return { kind: 'raid', phase, evidence: null, startedAt: null, durationMs: showConfig.raids.tapSeconds * 1000, voted: raidCounts() }
}

function stopRaid() {
  if (raidTimer) clearTimeout(raidTimer)
  raidTimer = undefined
  raidTouches.clear()
}

function clearRaidPlan() {
  raidGapsDrawn = new Set()
  stopRaid()
}

// What decides where a raid may strike: the order, and the gaps a vote or the accusation takes.
function raidRules() {
  return { sequence: showConfig.sequence, accusationBefore: showConfig.moles.accusationBefore, voteAfter: showConfig.moles.voteAfter }
}

// When the crews are formed: which gaps of the night get a raid.
function drawRaids() {
  raidGapsDrawn = new Set()
  if (!showConfig.raids.enabled) return
  const gaps = qualifyingGaps(raidRules(), state.moles.inPlay)
  raidGapsDrawn = drawRaidGaps(gaps, showConfig.raids.count)
}

// Due: the game has finished and the loading screen is up. It starts by itself after 2 to 5 seconds.
function beginRaid() {
  if (!showConfig.raids.enabled || connectedCrewPlayers().length < 2) return
  stopRaid()
  state.step = raidStep('due')
  raidTimer = setTimeout(startRaid, 2_000 + randomInt(3_001))
}

function startRaid() {
  const step = state.step
  raidTimer = undefined
  if (!step || step.kind !== 'raid' || step.phase !== 'due') return
  if (connectedCrewPlayers().length < 2) {
    state.step = null
    updateState()
    return
  }
  raidTouches.clear()
  state.step = { ...raidStep('on'), startedAt: Date.now() }
  raidTimer = setTimeout(resolveRaid, showConfig.raids.tapSeconds * 1000)
  updateState()
  emitRaidCards()
}

function raidCardFor(playerId: string): RaidCard | null {
  const step = state.step
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (!step || step.kind !== 'raid' || step.phase !== 'on' || !player?.team) return null
  return { touched: raidTouches.has(playerId) }
}

function emitRaidCardTo(playerId: string) {
  const card = raidCardFor(playerId)
  for (const socketId of playerSocketIds.get(playerId) ?? []) {
    for (const io of playerIos) io.sockets.sockets.get(socketId)?.emit('player:raid', card)
  }
}

function emitRaidCards() {
  for (const player of state.players) emitRaidCardTo(player.id)
}

// One touch, no payload. Before the raid is on, after it, twice, or without a crew: refused.
function recordRaidTouch(playerId: string | undefined): RaidTapResult {
  const step = state.step
  const player = playerId ? state.players.find((candidate) => candidate.id === playerId) : undefined
  if (!step || step.kind !== 'raid' || step.phase !== 'on' || !player?.connected || !player.team) return { ok: false, error: RAID_REFUSAL }
  if (raidTouches.has(player.id)) return { ok: false, error: 'Déjà fait.' }
  raidTouches.set(player.id, Date.now())
  step.voted = raidCounts()
  emitRaidCardTo(player.id)
  updateState()
  if (connectedCrewPlayers().every((candidate) => raidTouches.has(candidate.id))) resolveRaid()
  return { ok: true }
}

// The slowest pays: one fine per raid, taken from the caught player so that their crew pays.
function resolveRaid() {
  const step = state.step
  if (!step || step.kind !== 'raid' || step.phase !== 'on') return
  if (raidTimer) clearTimeout(raidTimer)
  const touches = raidPlayers().map((player) => ({ id: player.id, at: raidTouches.get(player.id) ?? null }))
  const caughtId = pickCaught(touches)
  const caught = state.players.find((player) => player.id === caughtId)
  if (!caught || !caughtId) {
    stopRaid()
    state.step = null
    updateState()
    emitRaidCards()
    return
  }
  const fine = showConfig.raids.finePoints
  creditPlayer(caught, -fine, 'raid')
  const fastestId = pickFastest(touches)
  if (fastestId) feedSideJob('raid-fastest', fastestId)
  step.voted = raidCounts()
  step.phase = 'result'
  step.startedAt = null
  step.raid = { caughtId, fastestId, fine, touched: raidTouches.has(caughtId) }
  raidTouches.clear()
  raidTimer = setTimeout(finishRaid, RAID_RESULT_MS)
  updateState()
  emitRaidCards()
}

function finishRaid() {
  raidTimer = undefined
  if (state.step?.kind !== 'raid') return
  state.step = null
  updateState()
}

// The host button: only in a gap where nothing else is going on. It does not use up a drawn raid.
function raidMayStartNow(): boolean {
  return showConfig.raids.enabled &&
    state.quiz.status === 'teams' &&
    !state.showFlow.finished &&
    state.step === null &&
    state.buzzer.status === 'idle' &&
    state.emojiGang.status === 'idle' &&
    state.streetScramble.status === 'idle' &&
    state.vicePrice.status === 'idle' &&
    state.barOuPasBar.status === 'idle' &&
    state.mostWanted.status === 'idle' &&
    state.focus.status === 'idle' &&
    state.theHeist.status === 'idle' &&
    state.safeCracker.status === 'idle' &&
    state.dyePack.status === 'idle' &&
    state.alibi.status === 'idle' &&
    !buyInBusy() &&
    state.theSwitch.status === 'idle' &&
    state.viceFm.status === 'idle' &&
    connectedCrewPlayers().length >= 2
}

function startRaidByHost() {
  if (!raidMayStartNow()) return
  beginRaid()
  updateState()
}

// ---------------------------------------------------------------------------------------------
// Dark ledger. While dark, the state sent to the TV and the phones carries each player's
// `teamScore` relative to the moment the ledger went dark: changes still show, totals cannot be
// computed. The host state keeps the real values.
// ---------------------------------------------------------------------------------------------

let darkBaseline: Map<string, number> | null = null

function ledgerIsDark(): boolean {
  const ending = showConfig.ending
  if (!ending.darkLedger) return false
  const darkIndex = showConfig.sequence.indexOf(ending.darkFrom)
  if (darkIndex < 0) return false
  const reached = state.showFlow.finished || state.showFlow.currentIndex >= darkIndex
  // The take step reveals the totals and ends the dark ledger.
  return reached && state.finale.status !== 'take' && state.finale.status !== 'winner'
}

function syncLedger() {
  const dark = ledgerIsDark()
  if (dark && !darkBaseline) {
    darkBaseline = new Map(state.players.map((player) => [player.id, player.teamScore]))
  }
  if (!dark) darkBaseline = null
  state.ledger = { dark }
}

function playersFor(real: boolean): Player[] {
  if (real || !darkBaseline) return state.players.map((player) => ({ ...player }))
  const baseline = darkBaseline
  return state.players.map((player) => ({ ...player, teamScore: player.teamScore - (baseline.get(player.id) ?? 0) }))
}

function getTeamScoreById(team: 'pink' | 'cyan'): number {
  return state.players
    .filter((player) => player.team === team)
    .reduce((total, player) => total + player.teamScore, 0)
}

function clearViceFmTimer() {
  if (viceFmTimer) clearTimeout(viceFmTimer)
  viceFmTimer = undefined
}

function maybeRevealWhenEveryoneAnswered() {
  if (state.quiz.status !== 'question') return
  if (everyConnectedPlayer((player) => currentAnswers.has(player.id))) {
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
  if (player) player.connected = manual.isManualId(playerId) || Boolean(playerSocketIds.get(playerId)?.size)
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
  if (typeof request.roomCode !== 'string') return 'Code incorrect.'
  if (request.playerId !== undefined && typeof request.playerId !== 'string') {
    return 'Session invalide. Rejoins la salle.'
  }
  if (request.resumeToken !== undefined && typeof request.resumeToken !== 'string') {
    return 'Session invalide. Rejoins la salle.'
  }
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

// Hosted mode: only a signed-in visitor gets a socket on the host server at all (see `hostedRequest`).
function isSignedInHostSocket(socket: Socket): boolean {
  return hosted && socket.nsp.server === hostIo
}

function isTrustedTestSocket(socket: Socket): boolean {
  if (hosted) return socket.handshake.auth?.role === 'host' && isSignedInHostSocket(socket)
  const origin = socket.handshake.headers.origin
  const trustedOrigin = origin === undefined || allowedHostOrigins.has(origin)
  const address = socket.handshake.address
  const loopbackAddress = address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1'
  return socket.handshake.auth?.role === 'host' && trustedOrigin && loopbackAddress
}

function isTrustedAdminSocket(socket: Socket): boolean {
  if (hosted) return socket.handshake.auth?.role === 'admin' && isSignedInHostSocket(socket)
  const origin = socket.handshake.headers.origin
  const trustedOrigin = origin === undefined || allowedHostOrigins.has(origin)
  const address = socket.handshake.address
  const loopbackAddress = address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1'
  return socket.handshake.auth?.role === 'admin' && trustedOrigin && loopbackAddress
}

function canEditShowConfiguration(): boolean {
  return state.buzzer.status === 'idle' &&
    state.finale.status === 'idle' &&
    !state.showFlow.finished &&
    state.showFlow.currentIndex === 0 &&
    state.quiz.status === 'idle' &&
    state.emojiGang.status === 'idle' &&
    state.streetScramble.status === 'idle' &&
    state.vicePrice.status === 'idle' &&
    state.barOuPasBar.status === 'idle' &&
    state.mostWanted.status === 'idle' &&
    state.focus.status === 'idle' &&
    state.theHeist.status === 'idle' &&
    state.safeCracker.status === 'idle' &&
    state.dyePack.status === 'idle' &&
    state.alibi.status === 'idle' &&
    !buyInBusy() &&
    state.theSwitch.status === 'idle' &&
    state.viceFm.status === 'idle'
}

function applyShowConfig(nextConfig: ShowConfig) {
  // The open intro may hold old cards; the host starts it again.
  state.intro = null
  resetNightStats()
  showConfig = nextConfig
  roomCode = (process.env.ROOM_CODE ?? showConfig.event.roomCode).toUpperCase()
  quizQuestions = showConfig.games.quiz.questions
  emojiGangTopics = capEmojiTopics(showConfig.games.emoji.topics)
  streetScrambleRounds = capRounds('street', showConfig.games.street.rounds)
  vicePriceRounds = capRounds('price', showConfig.games.price.rounds)
  barOuPasBarRounds = capRounds('bar', showConfig.games.bar.rounds)
  mostWantedRounds = capRounds('wanted', showConfig.games.wanted.rounds)
  focusRounds = capRounds('focus', showConfig.games.focus.rounds)
  theHeistWords = showConfig.games.heist.words
  viceFmRounds = capRounds('fm', showConfig.games.fm.rounds)
  quizDurationMs = showConfig.games.quiz.durationMs
  emojiGangDurationMs = showConfig.games.emoji.durationMs
  emojiGangTransitionMs = showConfig.games.emoji.transitionMs
  streetScrambleDurationMs = showConfig.games.street.durationMs
  streetScrambleTransitionMs = showConfig.games.street.transitionMs
  vicePriceDurationMs = showConfig.games.price.durationMs
  vicePriceTransitionMs = showConfig.games.price.transitionMs
  barOuPasBarDurationMs = showConfig.games.bar.durationMs
  barOuPasBarTransitionMs = showConfig.games.bar.transitionMs
  mostWantedDurationMs = showConfig.games.wanted.durationMs
  mostWantedTransitionMs = showConfig.games.wanted.transitionMs
  focusDurationMs = showConfig.games.focus.durationMs
  focusTransitionMs = showConfig.games.focus.transitionMs
  theHeistTransitionMs = showConfig.games.heist.transitionMs
  buyInDurationMs = showConfig.games.buyin.durationMs
  buyInStep = showConfig.games.buyin.step
  buyInMaxBet = showConfig.games.buyin.maxBet
  alibiScenariosList = showConfig.games.alibi.scenarios
  alibiTransitionMs = showConfig.games.alibi.transitionMs
  alibiPrepMs = showConfig.games.alibi.prepDurationMs
  alibiAnswerMs = showConfig.games.alibi.answerDurationMs
  dyeThemes = capRounds('dye', showConfig.games.dye.themes)
  dyeTransitionMs = showConfig.games.dye.transitionMs
  safeRounds = capRounds('safe', showConfig.games.safe.rounds)
  safeDurationMs = showConfig.games.safe.durationMs
  safeTransitionMs = showConfig.games.safe.transitionMs
  safeLockoutMs = showConfig.games.safe.lockoutMs
  theSwitchBluffDurationMs = showConfig.games.switch.bluffDurationMs
  theSwitchTransitionMs = showConfig.games.switch.transitionMs
  viceFmDurationMs = showConfig.games.fm.durationMs
  viceFmTransitionMs = showConfig.games.fm.transitionMs
  firstEmojiTopic = emojiGangTopics.films!

  state.roomCode = roomCode
  state.settings = getPublicShowSettings()
  state.sound = { muted: !showConfig.sound.enabled, volume: showConfig.sound.volume }
  state.showFlow = {
    currentIndex: 0,
    currentSegment: showConfig.sequence[0]!,
    finished: false,
  }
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
  state.buzzer = createEmptyBuzzerState()
  state.emojiGang = createEmptyEmojiGangState()
  state.streetScramble = createEmptyStreetScrambleState()
  state.vicePrice = createEmptyVicePriceState()
  state.barOuPasBar = createEmptyBarOuPasBarState()
  state.mostWanted = createEmptyMostWantedState()
  state.focus = createEmptyFocusState()
  state.theHeist = createEmptyTheHeistState()
  state.safeCracker = createEmptySafeCrackerState()
  state.dyePack = createEmptyDyePackState()
  state.alibi = createEmptyAlibiState()
  state.buyIn = createEmptyBuyInState()
  state.theSwitch = createEmptyTheSwitchState()
  resetCrowdBet()
  clearLoading()
  clearRaidPlan()
  state.viceFm = createEmptyViceFmState()
  state.finale = createEmptyFinaleState()
}

let stateSends = 0

// Manual mode (/test, host password only). Off by default: nothing below runs until the host turns it on.
let manualSocket: Socket | undefined
const MANUAL_API = {
  recordBuzzer, recordQuizAnswer, recordEmojiGangAnswer, recordStreetBuzz, recordVicePriceGuess, recordBarVote,
  recordMostWantedBuzz, recordFocusBuzz, placeBuyInBet, recordAlibiAnswer, recordSafeCode, resolveTheSwitchChoice,
  recordLeaderVote, recordFmBuzz, placeCrowdBet, recordRaidTouch, castBallot, openQuizQuestion,
  openEmojiGangClue, openStreetScrambleRound, openBarOuPasBarRound, openMostWantedRound,
  openFocusRound, openVicePriceRound, prepareAlibiTurn, vicePriceCents: () => vicePriceRounds[state.vicePrice.roundIndex]?.priceCents ?? null,
  prepareSafeRound, prepareTheHeistTurn, addCrewPoints, settleBuyIn, updateState,
  prepareDyeRound, prepareTheSwitchRound, openViceFmRound,
  // On-demand between-games moment, whatever the show data or chance gives. Crews and moles are dealt if missing.
  forceStep: (kind: 'raid' | 'vote' | 'accusation') => {
    if (state.players.some((player) => !player.team)) state.players.forEach((player, index) => { player.team = index % 2 === 0 ? 'pink' : 'cyan' })
    if (state.quiz.status === 'idle') state.quiz.status = 'teams'
    if (state.showView === 'lobby') state.showView = 'teams'
    stopRaid()
    if (stepTimer) clearTimeout(stepTimer)
    stepTimer = undefined
    stepBallots.clear()
    if (kind === 'raid') { state.step = raidStep('due'); updateState(); return true }
    if (!state.moles.inPlay) dealMoles()
    if (!state.moles.inPlay) return false
    if (kind === 'accusation') accusationOutcomes = null
    for (const record of moleRegistry.values()) {
      const job = record.jobs[0]
      if (job && !job.done) { job.progress = job.goal; job.done = true; job.doneAt = Date.now(); job.evidence = job.evidenceText }
    }
    state.step = dossierStepFor(kind)
    updateState()
    emitDossiers()
    return true
  },
  // Manual mode only: a jump to the finale has no night stats, so "La nuit en chiffres" would be left out. Two sample tiles.
  seedNight: () => {
    const [first, second] = state.players
    if (!first) return
    nightStats.fastestBuzz ??= { playerId: first.id, ms: 412 }
    nightStats.quizTop ??= { playerId: (second ?? first).id, score: 1200 }
    state.finale = createFinaleState('ready')
    updateState()
  },
  finishRaid: () => { if (raidTimer) clearTimeout(raidTimer); finishRaid() },
  startRaid: () => { if (raidTimer) clearTimeout(raidTimer); startRaid() },
  resolveRaid,
  moleOf: (team: CrewId) => [...moleRegistry.values()].find((record) => record.hidIn === team)?.playerId ?? null,
  // mode 'done' / 'failed' set every side job of the crew (or of both when team is null); 'none' removes them.
  setSideJobs: (team: CrewId | null, mode: 'done' | 'failed' | 'none') => {
    for (const [id, job] of [...sideJobRegistry]) {
      const owner = state.players.find((player) => player.id === job.ownerId)
      if (team && owner?.team !== team) continue
      if (mode === 'none') sideJobRegistry.delete(id)
      else { job.done = mode === 'done'; job.doneAt = mode === 'done' ? Date.now() : null }
    }
  },
}
const manual = createManual({
  state,
  fire: (event, payload) => {
    for (const listener of manualSocket?.listeners(event) ?? []) (listener as (payload?: unknown) => void)(payload)
  },
  api: MANUAL_API as unknown as Record<string, (...args: never[]) => unknown>,
  captureExtras: () => ({
    answers: new Map(currentAnswers),
    stats: new Map([...playerQuizStats].map(([id, value]) => [id, { ...value }])),
    votes: new Map(leaderVotes),
    barVotes: new Map(currentBarVotes),
    priceGuesses: new Map([...currentVicePriceGuesses].map(([id, value]) => [id, { ...value }])),
    alibi: { teams: [...alibiTeams], minCrew: alibiMinCrew, questions: [...alibiQuestions], used: new Set(alibiUsedSuspects), answers: new Map(alibiAnswers) },
    safe: { deals: new Map([...safeDeals].map(([id, clues]) => [id, [...clues]])), secret: safeSecret },
    buyIn: { bets: { ...buyInBets }, baseline: buyInBaseline ? { ...buyInBaseline } : null, target: buyInTarget },
    show: {
      ballots: new Map(stepBallots), rounds: structuredClone(stepRounds), accusation: structuredClone(accusationOutcomes),
      covers: new Map(coverOf), missions: structuredClone(missionJobs), raidTouches: new Map(raidTouches),
      moles: structuredClone([...moleRegistry]), sideJobs: structuredClone([...sideJobRegistry]),
      tiles: structuredClone(finaleTiles),
    },
    dyeCursors: { ...dyeCursors }, switchPairs: switchPairs.map((pair) => ({ ...pair })), fmRemainingMs, crowdPicks: new Map(crowdPicks),
  }),
  restoreExtras: (extras) => {
    const saved = extras as { answers: typeof currentAnswers; stats: typeof playerQuizStats; votes: typeof leaderVotes; priceGuesses: typeof currentVicePriceGuesses; alibi: { teams: CrewId[]; minCrew: number; questions: string[]; used: Set<string>; answers: Map<string, string> } }
    currentAnswers.clear()
    for (const [id, value] of saved.answers) currentAnswers.set(id, value)
    playerQuizStats.clear()
    for (const [id, value] of saved.stats) playerQuizStats.set(id, { ...value })
    leaderVotes.clear()
    for (const [id, value] of saved.votes) leaderVotes.set(id, value)
    currentBarVotes.clear()
    for (const [id, value] of (extras as { barVotes?: typeof currentBarVotes }).barVotes ?? []) currentBarVotes.set(id, value)
    currentVicePriceGuesses.clear()
    for (const [id, value] of saved.priceGuesses) currentVicePriceGuesses.set(id, { ...value })
    alibiTeams = [...saved.alibi.teams]; alibiMinCrew = saved.alibi.minCrew; alibiQuestions = [...saved.alibi.questions]
    alibiUsedSuspects = new Set(saved.alibi.used)
    alibiAnswers.clear()
    for (const [id, value] of saved.alibi.answers) alibiAnswers.set(id, value)
    const extra = extras as { safe: { deals: typeof safeDeals; secret: typeof safeSecret }; buyIn: { bets: typeof buyInBets; baseline: typeof buyInBaseline; target: typeof buyInTarget } }
    safeDeals.clear()
    for (const [id, clues] of extra.safe.deals) safeDeals.set(id, [...clues])
    safeSecret = extra.safe.secret
    buyInBets = { ...extra.buyIn.bets }
    buyInBaseline = extra.buyIn.baseline ? { ...extra.buyIn.baseline } : null
    buyInTarget = extra.buyIn.target
    emitSafeClues(); emitTheHeistSecret(); emitBuyInBets()
    const show = (extras as { show?: { ballots: typeof stepBallots; rounds: typeof stepRounds; accusation: typeof accusationOutcomes; covers: typeof coverOf; missions: typeof missionJobs; raidTouches: typeof raidTouches; moles: [string, MoleRecord][]; sideJobs: [string, SecretJob][]; tiles: typeof finaleTiles } }).show
    if (show) {
      stepBallots.clear(); for (const [k, v] of show.ballots) stepBallots.set(k, v)
      stepRounds = structuredClone(show.rounds); accusationOutcomes = structuredClone(show.accusation)
      coverOf.clear(); for (const [k, v] of show.covers) coverOf.set(k, v)
      missionJobs = structuredClone(show.missions)
      raidTouches.clear(); for (const [k, v] of show.raidTouches) raidTouches.set(k, v)
      moleRegistry.clear(); for (const [k, v] of structuredClone(show.moles)) moleRegistry.set(k, v)
      sideJobRegistry.clear(); for (const [k, v] of structuredClone(show.sideJobs)) sideJobRegistry.set(k, v)
      finaleTiles = structuredClone(show.tiles)
      emitDossiers(); emitBallots()
    }
    const games = extras as { dyeCursors: typeof dyeCursors; switchPairs: typeof switchPairs; fmRemainingMs: number; crowdPicks: typeof crowdPicks }
    dyeCursors = { ...games.dyeCursors }; switchPairs = games.switchPairs.map((pair) => ({ ...pair })); fmRemainingMs = games.fmRemainingMs
    crowdPicks.clear(); for (const [id, value] of games.crowdPicks) crowdPicks.set(id, value)
  },
  clearTimers: () => {
    clearQuizTimer(); clearEmojiGangTimer(); clearStreetScrambleTimer(); clearVicePriceTimer(); clearBarOuPasBarTimer()
    clearMostWantedTimer(); clearFocusTimer(); clearTheHeistTimer(); clearTheSwitchTimer(); clearSafeTimer()
    clearDyeTimer(); clearAlibiTimer(); clearBuyInTimer(); clearViceFmTimer()
    if (stepTimer) clearTimeout(stepTimer)
    stepTimer = undefined
    if (raidTimer) clearTimeout(raidTimer)
    raidTimer = undefined
    clearFinaleTileTimer()
  },
  removePlayers: (ids) => {
    state.players = state.players.filter((player) => !ids.has(player.id))
    for (const id of ids) {
      resumeTokens.delete(id)
      playerSocketIds.delete(id)
      currentAnswers.delete(id)
      playerQuizStats.delete(id)
    }
  },
  makeResumeToken: (playerId) => {
    const token = randomUUID()
    resumeTokens.set(playerId, token)
    return token
  },
  resetRoom: () => resetShowState('quiz'),
  refresh: () => updateState(),
})

function updateState(patch: Partial<RoomState> = {}) {
  stateSends += 1
  const now = Date.now()
  Object.assign(state, patch, { updatedAt: now, serverNow: now })
  if (state.leaders.open && state.showView === 'game') settleLeaders()
  refreshCrowdBetCounts()
  syncLedger()
  for (const socket of hostIo.sockets.sockets.values()) {
    const includeHeistSecret = socket.handshake.auth?.role === 'host'
    socket.emit('room:state', hostState(includeHeistSecret))
  }
  for (const io of playerIos) io.emit('room:state', publicState())
  for (const socket of hostIo.sockets.sockets.values()) socket.emit('manual:view', manual.view())
}

function hostState(includeHostSecrets: boolean): RoomState {
  return {
    ...state,
    serverNow: Date.now(),
    // Only the host console sees real crew totals and every night tile while the ledger is dark.
    players: playersFor(includeHostSecrets),
    moles: { ...state.moles, detail: includeHostSecrets ? moleHostDetail() : null, report: includeHostSecrets ? moleReport() : null },
    sideJobs: { detail: includeHostSecrets ? sideJobHostDetail() : null },
    finale: {
      ...state.finale,
      numbers: includeHostSecrets && state.finale.status !== 'idle' ? [...finaleTiles] : [...state.finale.numbers],
    },
    buzzer: {
      ...state.buzzer,
      lockedPlayerIds: [...state.buzzer.lockedPlayerIds],
    },
    // The TV and phones never see the buzz order.
    buzzOrder: includeHostSecrets ? state.buzzOrder.map((entry) => ({ ...entry })) : [],
    mostWanted: {
      ...state.mostWanted,
      expectedAnswer: includeHostSecrets ? state.mostWanted.expectedAnswer : null,
      lockedPlayerIds: [...state.mostWanted.lockedPlayerIds],
    },
    viceFm: {
      ...state.viceFm,
      expectedAnswer: includeHostSecrets ? state.viceFm.expectedAnswer : null,
      lockedPlayerIds: [...state.viceFm.lockedPlayerIds],
    },
    focus: {
      ...state.focus,
      expectedAnswer: includeHostSecrets ? state.focus.expectedAnswer : null,
      lockedPlayerIds: [...state.focus.lockedPlayerIds],
    },
    streetScramble: {
      ...state.streetScramble,
      expectedAnswer: includeHostSecrets ? state.streetScramble.expectedAnswer : null,
      lockedPlayerIds: [...state.streetScramble.lockedPlayerIds],
    },
    theHeist: {
      ...state.theHeist,
      secretWord: includeHostSecrets ? state.theHeist.secretWord : null,
      wordOutcomes: [...state.theHeist.wordOutcomes],
    },
    safeCracker: toSafeCrackerState(includeHostSecrets),
    dyePack: { ...state.dyePack },
    step: stepFor(includeHostSecrets),
    crowdBet: toCrowdBetState(),
    alibi: toAlibiState(),
    buyIn: toBuyInState(),
    theSwitch: {
      ...state.theSwitch,
      insiderBag: state.theSwitch.status === 'result' ? state.theSwitch.insiderBag : null,
    },
  }
}

function publicState(): RoomState {
  return {
    ...state,
    serverNow: Date.now(),
    players: playersFor(false),
    moles: { ...state.moles, detail: null, report: null },
    sideJobs: { detail: null },
    finale: { ...state.finale, numbers: [...state.finale.numbers] },
    buzzOrder: [],
    buzzer: {
      ...state.buzzer,
      lockedPlayerIds: [...state.buzzer.lockedPlayerIds],
    },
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
        ? { ...state.emojiGang.clue }
        : null,
      playedTopics: [...state.emojiGang.playedTopics],
      results: state.emojiGang.results.map((result) => ({ ...result })),
    },
    streetScramble: {
      ...state.streetScramble,
      expectedAnswer: null,
      round: state.streetScramble.round
        ? { ...state.streetScramble.round }
        : null,
      lockedPlayerIds: [...state.streetScramble.lockedPlayerIds],
    },
    vicePrice: {
      ...state.vicePrice,
      round: state.vicePrice.round ? { ...state.vicePrice.round } : null,
      results: state.vicePrice.results.map((result) => ({ ...result })),
    },
    barOuPasBar: {
      ...state.barOuPasBar,
      round: state.barOuPasBar.round ? { ...state.barOuPasBar.round } : null,
      choiceCounts: { ...state.barOuPasBar.choiceCounts },
      results: state.barOuPasBar.results.map((result) => ({ ...result })),
    },
    mostWanted: {
      ...state.mostWanted,
      expectedAnswer: null,
      round: state.mostWanted.round ? { ...state.mostWanted.round } : null,
      lockedPlayerIds: [...state.mostWanted.lockedPlayerIds],
      results: state.mostWanted.results.map((result) => ({ ...result })),
    },
    focus: {
      ...state.focus,
      expectedAnswer: null,
      round: state.focus.round ? { ...state.focus.round } : null,
      lockedPlayerIds: [...state.focus.lockedPlayerIds],
    },
    theHeist: {
      ...state.theHeist,
      secretWord: null,
      wordOutcomes: [...state.theHeist.wordOutcomes],
    },
    safeCracker: toSafeCrackerState(false),
    dyePack: { ...state.dyePack },
    step: stepFor(false),
    crowdBet: toCrowdBetState(),
    alibi: toAlibiState(),
    buyIn: toBuyInState(),
    theSwitch: {
      ...state.theSwitch,
      insiderBag: state.theSwitch.status === 'result' ? state.theSwitch.insiderBag : null,
    },
    viceFm: {
      ...state.viceFm,
      round: state.viceFm.round ? { ...state.viceFm.round } : null,
      results: state.viceFm.results.map((result) => ({ ...result })),
      lockedPlayerIds: [...state.viceFm.lockedPlayerIds],
      expectedAnswer: null,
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

if (hosted) {
  // On a host, the platform's proxy reaches the app on every interface. HOSTED_BIND narrows it
  // (127.0.0.1 to try hosted mode on the Mac).
  const bind = process.env.HOSTED_BIND ?? '0.0.0.0'
  hostServer.listen(port, bind, () => {
    console.log(`Hosted mode on ${bind}:${port}. Players: /play. Host, TV, admin, test: behind the password.`)
    console.log(hostedPublicUrl ? `Guest join: ${guestUrl}` : 'Guest address: set at the first sign-in.')
  })
} else {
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
}
