import { randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import {
  AVATARS,
  type JoinRequest,
  type JoinResult,
  type Player,
  type RoomState,
  type ShowView,
} from '../src/types.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distDirectory = join(__dirname, '..', 'dist')
const port = Number(process.env.PORT ?? 4173)
const simulatorPort = Number(process.env.SIMULATOR_PORT ?? 4174)
const hostAddress = '127.0.0.1'
const guestAddress = process.env.GUEST_HOST ?? findPrivateAddress()
const roomCode = (process.env.ROOM_CODE ?? 'VICE27').toUpperCase()
const guestUrl = `http://${guestAddress}:${port}/play`

const state: RoomState = {
  roomCode,
  roomOpen: true,
  showView: 'lobby',
  guestUrl,
  players: [],
  updatedAt: Date.now(),
}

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

const hostIo = new Server(hostServer, socketOptions)
const guestIo = new Server(guestServer, socketOptions)
const simulatorIo = new Server(simulatorServer, socketOptions)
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
  socket.emit('room:state', state)

  socket.on('host:set-room-open', (roomOpen: unknown) => {
    if (typeof roomOpen !== 'boolean') return
    updateState({ roomOpen })
  })

  socket.on('host:set-view', (showView: unknown) => {
    if (!isShowView(showView)) return
    updateState({ showView })
  })

  socket.on('host:remove-player', (playerId: unknown) => {
    if (typeof playerId !== 'string') return
    const player = state.players.find((candidate) => candidate.id === playerId)
    if (!player) return
    state.players = state.players.filter((candidate) => candidate.id !== playerId)
    updateState()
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
        const validationError = validateJoin(request)
        if (validationError) {
          acknowledge({ ok: false, error: validationError })
          return
        }

        const existing = request.playerId
          ? state.players.find((player) => player.id === request.playerId)
          : undefined

        if (existing) {
          existing.nickname = request.nickname.trim()
          existing.avatar = request.avatar
          existing.connected = true
          joinedPlayerId = existing.id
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
          state.players.push(player)
          joinedPlayerId = player.id
        }

        updateState()
        acknowledge({ ok: true, playerId: joinedPlayerId, state: publicState() })
      },
    )

    socket.on('disconnect', () => {
      if (!joinedPlayerId) return
      const player = state.players.find((candidate) => candidate.id === joinedPlayerId)
      if (!player) return
      player.connected = false
      updateState()
    })
  })
}

registerPlayerSocket(guestIo)
registerPlayerSocket(simulatorIo)

function validateJoin(request: JoinRequest): string | null {
  if (!state.roomOpen) return 'La salle est fermée.'
  if (!request || typeof request !== 'object') return 'Demande invalide.'
  if (request.roomCode?.trim().toUpperCase() !== roomCode) return 'Code incorrect.'
  if (typeof request.nickname !== 'string') return 'Entre un prénom.'

  const nickname = request.nickname.trim()
  if (nickname.length < 1 || nickname.length > 24) {
    return 'Le prénom doit contenir entre 1 et 24 caractères.'
  }

  if (!AVATARS.some((avatar) => avatar.id === request.avatar)) {
    return 'Choisis un avatar valide.'
  }

  if (!request.playerId && state.players.length >= 8) {
    return 'La salle est pleine.'
  }

  const duplicateName = state.players.some(
    (player) =>
      player.id !== request.playerId &&
      player.nickname.localeCompare(nickname, 'fr', { sensitivity: 'base' }) === 0,
  )
  if (duplicateName) return 'Ce prénom est déjà utilisé.'

  return null
}

function updateState(patch: Partial<RoomState> = {}) {
  Object.assign(state, patch, { updatedAt: Date.now() })
  hostIo.emit('room:state', state)
  for (const io of playerIos) io.emit('room:state', publicState())
}

function publicState(): RoomState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      quizScore: 0,
    })),
  }
}

function isShowView(value: unknown): value is ShowView {
  return value === 'lobby' || value === 'teams' || value === 'game'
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
