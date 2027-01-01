import type { Player, RoomState } from '../../src/types.ts'
import { gameKeyForSegment, MANUAL_GAMES } from './registry.ts'
import type { ManualCtx, ManualScreen } from './types.ts'

// Everything the engine needs from server/index.ts. The live room state is mutated in place.
export type ManualHost = {
  state: RoomState
  fire: (event: string, payload?: unknown) => void
  api: ManualCtx['api']
  // Module variables outside the state (answers, stats). Copied on every snapshot, put back on Retour.
  captureExtras: () => unknown
  restoreExtras: (extras: unknown) => void
  clearTimers: () => void
  removePlayers: (ids: Set<string>) => void
  makeResumeToken: (playerId: string) => string
  // Puts the room back to the lobby (same as "Recommencer").
  resetRoom: () => void
  // Sends the room state to every screen.
  refresh: () => void
}

export type ManualView = {
  on: boolean
  games: { segment: string; label: string }[]
  currentSegment: string | null
  screen: { id: string; label: string; canNext: boolean; outcomes: { id: string; label: string }[] } | null
  introLabel: string | null
  canBack: boolean
  players: { id: string; nickname: string; team: Player['team'] }[]
}

const NAMES = ['Alex', 'Camille', 'Dominique', 'Charlie', 'Sacha', 'Robin', 'Morgan', 'Louison']
const AVATAR = 'sunset' as Player['avatar']
const MAX_SNAPSHOTS = 300

export function createManual(host: ManualHost) {
  let on = false
  const ids: string[] = []
  // Simplest correct Retour: a full copy of the room state plus the extras before each step.
  const stack: { state: RoomState; extras: unknown }[] = []

  const isManualId = (id: string) => ids.includes(id)
  const ctx = (): ManualCtx => ({ state: host.state, fire: host.fire, api: host.api, playerIds: [...ids] })

  function snapshot() {
    stack.push({ state: structuredClone(host.state), extras: host.captureExtras() })
    if (stack.length > MAX_SNAPSHOTS) stack.shift()
  }

  function currentScreen(): ManualScreen | null {
    const state = host.state
    if (state.intro || state.showFlow.finished) return null
    const game = MANUAL_GAMES[gameKeyForSegment(state.showFlow.currentSegment)]
    return game?.screens.find((screen) => screen.when(state)) ?? null
  }

  function view(): ManualView {
    const state = host.state
    const screen = currentScreen()
    const intro = state.intro
    return {
      on,
      games: state.settings.sequence.map((segment) => ({ segment, label: segment })),
      currentSegment: state.showFlow.finished ? 'finale' : state.showFlow.currentSegment,
      screen: screen
        ? { id: screen.id, label: screen.label, canNext: Boolean(screen.next), outcomes: (screen.outcomes ?? []).map(({ id, label }) => ({ id, label })) }
        : null,
      introLabel: intro ? `Intro · carte ${intro.cardIndex + 1} sur ${intro.totalCards}` : null,
      canBack: stack.length > 0,
      players: on ? state.players.filter((p) => isManualId(p.id)).map((p) => ({ id: p.id, nickname: p.nickname, team: p.team })) : [],
    }
  }

  function start(): { ok: true } | { ok: false; error: string } {
    if (on) return { ok: true }
    if (host.state.players.length > 0) {
      return { ok: false, error: 'Des joueurs sont déjà connectés. Retire-les avant de lancer le mode manuel.' }
    }
    on = true
    host.resetRoom()
    NAMES.forEach((nickname, index) => {
      const id = `manual-${index + 1}`
      ids.push(id)
      host.state.players.push({ id, nickname, avatar: AVATAR, connected: true, team: null, quizScore: 0, teamScore: 0 })
      host.makeResumeToken(id)
    })
    stack.length = 0
    return { ok: true }
  }

  function reset() {
    if (!on) return
    on = false
    host.clearTimers()
    host.removePlayers(new Set(ids))
    ids.length = 0
    stack.length = 0
    host.resetRoom()
  }

  function jump(segment: unknown) {
    if (!on || typeof segment !== 'string') return
    if (!host.state.settings.sequence.includes(segment as never)) return
    snapshot()
    host.clearTimers()
    host.fire('host:test-select-segment', segment)
    // Pretend players are crewed alternately by the reset, except on the quiz where crews form at its end.
    host.fire('host:intro-start', { kind: 'game', key: gameKeyForSegment(segment) })
  }

  function next() {
    if (!on) return
    const state = host.state
    snapshot()
    if (state.intro) host.fire('host:intro-next')
    else if (state.buyIn.status === 'payout') host.fire('host:buyin-dismiss')
    else if (state.showFlow.finished) host.fire('host:finale-next')
    else currentScreen()?.next?.(ctx())
  }

  function back() {
    const previous = stack.pop()
    if (!on || !previous) return
    host.clearTimers()
    Object.assign(host.state, previous.state)
    host.restoreExtras(previous.extras)
    host.refresh()
  }

  function outcome(id: unknown) {
    if (!on || typeof id !== 'string') return
    const found = currentScreen()?.outcomes?.find((item) => item.id === id)
    if (!found) return
    snapshot()
    found.apply(ctx())
  }

  return { view, start, reset, jump, next, back, outcome, isManualId, isOn: () => on, ids: () => [...ids] }
}
