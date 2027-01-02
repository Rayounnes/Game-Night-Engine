import type { Player, RoomState } from '../../src/types.ts'
import { gameKeyForSegment, MANUAL_GAMES } from './registry.ts'
import { finaleOutcomes, stepScreen } from './show.ts'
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

const FINALE_LABELS: Record<string, string> = {
  ready: 'Finale prête',
  numbers: 'La nuit en chiffres',
  accusePink: 'Accusation du crew Vice',
  molePink: 'La taupe du crew Vice',
  accuseCyan: 'Accusation du crew City',
  moleCyan: 'La taupe du crew City',
  bill: 'La note des taupes',
  sideJobs: 'Les petits boulots',
  take: 'Le butin des deux crews',
  winner: 'Scores finaux et crew gagnant',
}

type Moment = { kind: 'raid' | 'vote' | 'accusation'; saved: { state: RoomState; extras: unknown; introPending: boolean } }
const MOMENTS: Record<string, { kind: Moment['kind']; label: string }> = {
  'moment:raid': { kind: 'raid', label: 'Descente de police' },
  'moment:vote': { kind: 'vote', label: 'Vote des taupes' },
  'moment:accusation': { kind: 'accusation', label: 'Accusation finale' },
}

export type ManualView = {
  on: boolean
  // Show order: each chapter intro sits before its first game. A chapter item is 'chapter:<id>'.
  games: { segment: string; label: string | null }[]
  currentSegment: string | null
  // The item of the list on screen now (a chapter while its intro plays).
  currentItem: string | null
  screen: { id: string; label: string; canNext: boolean; outcomes: { id: string; label: string }[] } | null
  introLabel: string | null
  canBack: boolean
  // Suivant does something now. When false, nextWhy says why (French).
  canNext: boolean
  nextWhy: string | null
  players: { id: string; nickname: string; team: Player['team'] }[]
  // Changes each time the pretend players are made again: the phone preview must ask for the new token.
  roster: number
}

const NAMES = ['Alex', 'Camille', 'Dominique', 'Charlie', 'Sacha', 'Robin', 'Morgan', 'Louison', 'Andrea', 'Noa', 'Eden', 'Lou']
export const MIN_PLAYERS = 4
export const MAX_PLAYERS = NAMES.length
export const DEFAULT_PLAYERS = 10
// Anything that is not a whole number from 4 to 12 gives the default.
export const clampCount = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, value)) : DEFAULT_PLAYERS)
const AVATAR = 'sunset' as Player['avatar']
const MAX_SNAPSHOTS = 300

export function createManual(host: ManualHost) {
  let on = false
  const ids: string[] = []
  // Simplest correct Retour: a full copy of the room state plus the extras before each step.
  const stack: { state: RoomState; extras: unknown; introPending: boolean; moment: Moment | null; appliedVote: string | null }[] = []
  // A between-games moment forced from the list: where to go back to when it ends.
  let moment: Moment | null = null
  // Short text of the mole vote outcome the owner applied, shown on the sealed screen.
  let appliedVote: string | null = null
  let roster = 0
  // True right after a game ended: the next game (or its chapter) intro has not been shown yet.
  let introPending = false

  const isManualId = (id: string) => ids.includes(id)
  const ctx = (): ManualCtx => ({ state: host.state, fire: host.fire, api: host.api, playerIds: [...ids] })

  function snapshot() {
    stack.push({ state: structuredClone(host.state), extras: host.captureExtras(), introPending, moment, appliedVote })
    if (stack.length > MAX_SNAPSHOTS) stack.shift()
  }

  // Each chapter goes just before the first segment of the show that plays one of its games.
  function items(): { segment: string; label: string | null }[] {
    const chapters = host.state.settings.intros.chapters
    const placed = new Set<string>()
    const list: { segment: string; label: string | null }[] = []
    for (const segment of host.state.settings.sequence) {
      const chapter = chapters.find((item) => !placed.has(item.id) && item.games.includes(gameKeyForSegment(segment)))
      if (chapter) { placed.add(chapter.id); list.push({ segment: `chapter:${chapter.id}`, label: chapter.name }) }
      list.push({ segment, label: null })
    }
    list.push({ segment: 'finale', label: 'Finale et nuit en chiffres' })
    for (const [segment, { label }] of Object.entries(MOMENTS)) list.push({ segment, label })
    return list
  }

  function chapterFirstSegment(id: string): string | undefined {
    const list = items()
    const at = list.findIndex((item) => item.segment === `chapter:${id}`)
    return at >= 0 ? list[at + 1]?.segment : undefined
  }

  function currentScreen(): ManualScreen | null {
    const state = host.state
    if (state.intro) return null
    if (state.buyIn.status === 'payout') return { id: 'buyin:payout', label: 'Gains de la mise du Buy-In', when: () => true, next: () => host.fire('host:buyin-dismiss') }
    if (state.step) return stepScreen(state, stepNext, appliedVote)
    if (state.showFlow.finished) {
      const status = state.finale.status
      const last = state.finale.steps.indexOf(status as never) === state.finale.steps.length - 1
      return { id: `finale:${status}`, label: FINALE_LABELS[status] ?? 'Finale', when: () => true, next: last ? undefined : () => host.fire('host:finale-next'), outcomes: finaleOutcomes(state) }
    }
    if (introPending) return { id: 'gap:intro', label: 'Entre deux jeux : la prochaine intro va commencer', when: () => true, next: () => startNextIntro() }
    const game = MANUAL_GAMES[gameKeyForSegment(state.showFlow.currentSegment)]
    return game?.screens.find((screen) => screen.when(state)) ?? null
  }

  // One Suivant moves the gap one phase on.
  function stepNext() {
    const step = host.state.step
    if (!step) return
    if (step.kind === 'raid') {
      if (step.phase === 'due') host.api.startRaid?.()
      else if (step.phase === 'on') host.api.resolveRaid?.()
      else if (step.phase === 'result') host.api.finishRaid?.()
      else host.fire('host:step-skip')
      return
    }
    if (step.phase === 'vote') appliedVote = null
    const phaseBefore = step.phase
    if (step.phase === 'due') host.fire('host:step-start')
    else if (step.phase === 'evidence') host.fire('host:step-open-vote')
    else if (step.phase === 'vote') host.fire('host:step-close')
    else host.fire('host:step-continue')
    // A step that refuses to move on is dropped, so Suivant never does nothing.
    if (host.state.step === step && step.phase === phaseBefore) host.fire('host:step-skip')
  }

  // Chapter intro first when this game opens a chapter, else the game intro.
  function startNextIntro() {
    introPending = false
    const segment = host.state.showFlow.currentSegment
    const list = items()
    const at = list.findIndex((item) => item.segment === segment)
    const before = at > 0 ? list[at - 1] : undefined
    if (before?.segment.startsWith('chapter:')) host.fire('host:intro-start', { kind: 'chapter', key: before.segment.slice('chapter:'.length) })
    if (!host.state.intro) host.fire('host:intro-start', { kind: 'game', key: gameKeyForSegment(segment) })
  }

  function nextState(): { canNext: boolean; nextWhy: string | null } {
    const state = host.state
    if (state.intro || state.buyIn.status === 'payout' || state.step || introPending) return { canNext: true, nextWhy: null }
    if (state.showFlow.finished) {
      const last = state.finale.steps.indexOf(state.finale.status as never) >= state.finale.steps.length - 1
      return last ? { canNext: false, nextWhy: 'Fin de la soirée : rien après les scores finaux' } : { canNext: true, nextWhy: null }
    }
    const screen = currentScreen()
    if (!screen) return { canNext: false, nextWhy: 'Écran sans étape suivante : choisis un jeu dans la liste' }
    if (!screen.next) return { canNext: false, nextWhy: (screen.outcomes?.length ?? 0) > 0 ? 'Choisis une issue ci-dessous' : 'Rien à faire ici : attends la fin du temps ou utilise Retour' }
    return { canNext: true, nextWhy: null }
  }

  function view(): ManualView {
    const state = host.state
    const screen = currentScreen()
    const intro = state.intro
    return {
      on,
      games: items(),
      currentSegment: state.showFlow.finished ? 'finale' : state.showFlow.currentSegment,
      currentItem: moment ? `moment:${moment.kind}` : intro?.kind === 'chapter' ? `chapter:${intro.key}` : state.showFlow.finished ? 'finale' : state.showFlow.currentSegment,
      screen: screen
        ? { id: screen.id, label: screen.label, canNext: Boolean(screen.next), outcomes: (screen.outcomes ?? []).map(({ id, label }) => ({ id, label })) }
        : null,
      introLabel: intro ? `${intro.kind === 'chapter' ? 'Intro du chapitre' : 'Intro du jeu'} · carte ${intro.cardIndex + 1} sur ${intro.totalCards}` : null,
      roster,
      canBack: stack.length > 0,
      ...nextState(),
      players: on ? state.players.filter((p) => isManualId(p.id)).map((p) => ({ id: p.id, nickname: p.nickname, team: p.team })) : [],
    }
  }

  function start(count?: unknown): { ok: true } | { ok: false; error: string } {
    if (on) return { ok: true }
    if (host.state.players.length > 0) {
      return { ok: false, error: 'Des joueurs sont déjà connectés. Retire-les avant de lancer le mode manuel.' }
    }
    on = true
    host.resetRoom()
    createPlayers(clampCount(count))
    stack.length = 0
    introPending = false
    moment = null
    appliedVote = null
    return { ok: true }
  }

  function createPlayers(count: number) {
    roster += 1
    NAMES.slice(0, count).forEach((nickname, index) => {
      const id = `manual-${index + 1}`
      ids.push(id)
      host.state.players.push({ id, nickname, avatar: AVATAR, connected: true, team: null, quizScore: 0, teamScore: 0 })
      host.makeResumeToken(id)
    })
  }

  // Réinitialiser: wipe scores and start again with fresh pretend players, still in manual mode.
  function restart(count?: unknown) {
    if (!on) return
    host.clearTimers()
    host.removePlayers(new Set(ids))
    ids.length = 0
    stack.length = 0
    introPending = false
    moment = null
    appliedVote = null
    host.resetRoom()
    createPlayers(clampCount(count))
    host.refresh()
  }

  // The "Mode manuel" switch off: the pretend players and the scores go.
  function reset() {
    if (!on) return
    on = false
    host.clearTimers()
    host.removePlayers(new Set(ids))
    ids.length = 0
    stack.length = 0
    introPending = false
    moment = null
    appliedVote = null
    host.resetRoom()
  }

  // Forces a raid, a mole vote or the accusation now, through the real game code.
  function startMoment(kind: Moment['kind']) {
    snapshot()
    host.clearTimers()
    const saved = moment?.saved ?? { state: structuredClone(host.state), extras: host.captureExtras(), introPending }
    const state = host.state
    if (state.buyIn.status === 'payout') host.fire('host:buyin-dismiss')
    state.intro = null
    if (state.showFlow.finished) state.showFlow = { ...state.showFlow, finished: false }
    introPending = false
    appliedVote = null
    if ((host.api.forceStep as ((k: string) => unknown) | undefined)?.(kind) === false) return
    moment = { kind, saved }
    host.refresh()
  }

  // The forced moment is over: back to where the owner was. Scores, crews and moles stay as they are now.
  function endMoment(): boolean {
    if (!moment || host.state.step) return false
    const { saved } = moment
    moment = null
    const now = structuredClone(host.state)
    const show = (host.captureExtras() as { show: unknown }).show
    host.clearTimers()
    Object.assign(host.state, structuredClone(saved.state), { players: now.players, moles: now.moles })
    host.restoreExtras({ ...(saved.extras as object), show })
    introPending = saved.introPending
    host.refresh()
    return true
  }

  function jump(segment: unknown) {
    if (!on || typeof segment !== 'string') return
    if (segment.startsWith('chapter:')) {
      const chapterId = segment.slice('chapter:'.length)
      const first = chapterFirstSegment(chapterId)
      if (!first) return
      snapshot()
      host.clearTimers()
      introPending = false
      host.fire('host:test-select-segment', first)
      host.fire('host:intro-start', { kind: 'chapter', key: chapterId })
      return
    }
    if (segment in MOMENTS) { startMoment(MOMENTS[segment]!.kind); return }
    if (segment === 'finale') {
      snapshot()
      host.clearTimers()
      introPending = false
      moment = null
      host.fire('host:test-select-segment', 'finale')
      host.api.seedNight?.()
      return
    }
    if (!host.state.settings.sequence.includes(segment as never)) return
    snapshot()
    host.clearTimers()
    introPending = false
    moment = null
    host.fire('host:test-select-segment', segment)
    // Pretend players are crewed alternately by the reset, except on the quiz where crews form at its end.
    host.fire('host:intro-start', { kind: 'game', key: gameKeyForSegment(segment) })
  }

  function next() {
    if (!on) return
    const state = host.state
    if (endMoment()) return
    snapshot()
    const segmentBefore = state.showFlow.currentSegment
    const finishedBefore = state.showFlow.finished
    if (state.intro) {
      const chapterEnds = state.intro.kind === 'chapter' && state.intro.cardIndex + 1 >= state.intro.totalCards
      host.fire('host:intro-next')
      // The chapter intro hands over to the game intro of its first game, as on the night.
      if (chapterEnds) host.fire('host:intro-start', { kind: 'game', key: gameKeyForSegment(state.showFlow.currentSegment) })
    }
    else if (state.buyIn.status === 'payout') host.fire('host:buyin-dismiss')
    else if (state.step) stepNext()
    else if (state.showFlow.finished) host.fire('host:finale-next')
    else if (introPending) { startNextIntro(); if (!state.intro) currentScreen()?.next?.(ctx()) }
    else currentScreen()?.next?.(ctx())
    if (endMoment()) return
    // A game ended: the next item of the list is its step, then the next game intro.
    if (!finishedBefore && !state.showFlow.finished && state.showFlow.currentSegment !== segmentBefore) { introPending = true; host.refresh() }
  }

  function back() {
    const previous = stack.pop()
    if (!on || !previous) return
    host.clearTimers()
    introPending = previous.introPending
    moment = previous.moment
    appliedVote = previous.appliedVote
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
    if (id.startsWith('mole-')) { appliedVote = found.short ?? null; host.refresh() }
    endMoment()
  }

  return { view, start, reset, restart, jump, next, back, outcome, isManualId, isOn: () => on, ids: () => [...ids] }
}
