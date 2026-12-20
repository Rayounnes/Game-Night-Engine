// Which sound plays when. Pure: no audio, no timers, no DOM. Two room states in, cue names out.
// The engine (engine.ts) knows how each cue sounds; this file only knows when it plays.
import { blackoutIsLive } from '../blackout'
import type { CrewId, RoomState } from '../types'

export const CUE_NAMES = [
  'pop',
  'sting',
  'go',
  'tick',
  'tick-high',
  'buzzer',
  'buzz',
  'chime',
  'siren',
  'skip',
  'reveal',
  'cash',
  'thud',
  'alarm',
  'clunk',
  'boom',
  'verdict-match',
  'verdict-mismatch',
  'vault',
  'swell',
  'jingle',
  'tile',
  'count',
  'signal',
  'unmask',
] as const

export type CueName = (typeof CUE_NAMES)[number]

// Sounds that repeat for as long as a state lasts. Derived from the current state only,
// so a page that loads in the middle of a show picks them up without any event.
export const LOOP_NAMES = ['dye-tick', 'drumroll'] as const
export type LoopName = (typeof LOOP_NAMES)[number]

// When several cues fall on one change, the first ones in this list are kept.
const PRIORITY: CueName[] = [
  'jingle',
  'unmask',
  'signal',
  'count',
  'tile',
  'boom',
  'siren',
  'verdict-mismatch',
  'verdict-match',
  'chime',
  'clunk',
  'buzz',
  'buzzer',
  'vault',
  'alarm',
  'cash',
  'thud',
  'reveal',
  'swell',
  'sting',
  'go',
  'skip',
  'pop',
]

export const MAX_CUES_PER_CHANGE = 2

const crews: CrewId[] = ['pink', 'cyan']

export type TimedPhase = {
  // Changes whenever a new countdown starts (new round, or the clock restarted).
  key: string
  startedAt: number
  durationMs: number
}

// The countdown the players are playing against, if there is one. The Dye Pack fuse is
// never a countdown here: the client does not know it.
export function activeTimer(state: RoomState): TimedPhase | null {
  const phase = (game: string, runId: string | null, startedAt: number | null, durationMs: number) =>
    startedAt === null ? null : { key: `${game}|${runId ?? ''}|${startedAt}`, startedAt, durationMs }

  if (state.viceFm.status !== 'idle') return null // the song clip plays: no ticks over it
  if (state.quiz.status === 'question') {
    return phase('quiz', `${state.quiz.runId}:${state.quiz.questionIndex}`, state.quiz.startedAt, state.quiz.durationMs)
  }
  if (
    state.emojiGang.status === 'clue' &&
    state.buzzer.context === 'emoji' &&
    state.buzzer.status === 'open'
  ) {
    return phase('emoji', `${state.buzzer.runId}`, state.emojiGang.startedAt, state.emojiGang.durationMs)
  }
  const simple: Array<[string, string | null, number | null, number, boolean]> = [
    ['street', state.streetScramble.runId, state.streetScramble.startedAt, state.streetScramble.durationMs, state.streetScramble.status === 'round'],
    ['price', state.vicePrice.runId, state.vicePrice.startedAt, state.vicePrice.durationMs, state.vicePrice.status === 'round'],
    ['bar', state.barOuPasBar.runId, state.barOuPasBar.startedAt, state.barOuPasBar.durationMs, state.barOuPasBar.status === 'round'],
    ['wanted', state.mostWanted.runId, state.mostWanted.startedAt, state.mostWanted.durationMs, state.mostWanted.status === 'round'],
    ['focus', state.focus.runId, state.focus.startedAt, state.focus.durationMs, state.focus.status === 'round'],
    ['heist', state.theHeist.runId, state.theHeist.startedAt, state.theHeist.durationMs, state.theHeist.status === 'turn'],
    ['safe', state.safeCracker.runId, state.safeCracker.startedAt, state.safeCracker.durationMs, state.safeCracker.status === 'round'],
    ['alibi', state.alibi.runId, state.alibi.startedAt, state.alibi.durationMs, state.alibi.status === 'prep' || state.alibi.status === 'question'],
    ['buyin', state.buyIn.runId, state.buyIn.startedAt, state.buyIn.durationMs, state.buyIn.status === 'betting'],
    ['switch', state.theSwitch.runId, state.theSwitch.startedAt, state.theSwitch.durationMs, state.theSwitch.status === 'bluff'],
  ]
  for (const [game, runId, startedAt, durationMs, active] of simple) {
    if (active) return phase(game, runId, startedAt, durationMs)
  }
  return null
}

export function secondsLeft(timer: TimedPhase, serverNowMs: number): number {
  const remaining = Math.max(0, timer.durationMs - (serverNowMs - timer.startedAt))
  return Math.ceil(remaining / 1000)
}

// What the countdown clock does when the second changes. `lastSecond` is what the clock
// showed the last time we looked (null on the first look: that look is always silent).
export function timerCues(
  seconds: number,
  lastSecond: number | null,
  tickFrom: number,
): CueName[] {
  if (lastSecond === null || seconds >= lastSecond) return []
  if (seconds === 0) return ['buzzer']
  if (tickFrom > 0 && seconds <= tickFrom) return [seconds <= 3 ? 'tick-high' : 'tick']
  return []
}

// True while the Vice FM song clip is playing. Stings and ticks stay out of its way.
export function viceFmClipPlaying(state: RoomState): boolean {
  const fm = state.viceFm
  if (fm.status === 'round') return Boolean(fm.round?.audioUrl)
  if (fm.status === 'reveal') return Boolean(fm.revealAudioUrl)
  return false
}

export function activeLoops(state: RoomState): LoopName[] {
  const loops: LoopName[] = []
  if (state.dyePack.status === 'live') loops.push('dye-tick')
  if (state.finale.status === 'ready') loops.push('drumroll')
  return loops
}

// Between games: the lobby, or the screen after a game is finished. No game is on.
export function ambienceWanted(state: RoomState): boolean {
  return (
    state.quiz.status === 'idle' &&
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
    state.buyIn.status === 'idle' &&
    state.theSwitch.status === 'idle' &&
    state.viceFm.status === 'idle' &&
    state.finale.status === 'idle'
  )
}

type Intro = { status: string; index: number }

function introOf(state: RoomState): Intro[] {
  return [
    // The quiz has a short transition before every question; only the first one is an intro.
    { status: state.quiz.status, index: state.quiz.questionIndex === 0 ? 0 : -1 },
    { status: state.emojiGang.status, index: 0 },
    { status: state.streetScramble.status, index: 0 },
    { status: state.vicePrice.status, index: 0 },
    { status: state.barOuPasBar.status, index: 0 },
    { status: state.mostWanted.status, index: 0 },
    { status: state.focus.status, index: 0 },
    { status: state.theHeist.status, index: 0 },
    { status: state.safeCracker.status, index: 0 },
    { status: state.dyePack.status, index: 0 },
    { status: state.alibi.status, index: 0 },
    { status: state.theSwitch.status, index: 0 },
    { status: state.viceFm.status, index: 0 },
  ]
}

function revealEntered(prev: RoomState, next: RoomState): boolean {
  const pairs: Array<[string, string, string]> = [
    [prev.quiz.status, next.quiz.status, 'reveal'],
    [prev.emojiGang.status, next.emojiGang.status, 'reveal'],
    [prev.streetScramble.status, next.streetScramble.status, 'reveal'],
    [prev.vicePrice.status, next.vicePrice.status, 'reveal'],
    [prev.barOuPasBar.status, next.barOuPasBar.status, 'reveal'],
    [prev.mostWanted.status, next.mostWanted.status, 'reveal'],
    [prev.focus.status, next.focus.status, 'reveal'],
    [prev.safeCracker.status, next.safeCracker.status, 'reveal'],
    [prev.viceFm.status, next.viceFm.status, 'reveal'],
    [prev.alibi.status, next.alibi.status, 'compare'],
    [prev.theSwitch.status, next.theSwitch.status, 'result'],
  ]
  return pairs.some(([before, after, target]) => before !== target && after === target)
}

// Total of the points of players who were on the same crew in both states.
function crewDelta(prev: RoomState, next: RoomState): { up: boolean; down: boolean } {
  let up = false
  let down = false
  for (const crew of crews) {
    let delta = 0
    for (const player of next.players) {
      if (player.team !== crew) continue
      const before = prev.players.find((candidate) => candidate.id === player.id)
      if (!before || before.team !== crew) continue
      delta += player.teamScore - before.teamScore
    }
    if (delta > 0) up = true
    if (delta < 0) down = true
  }
  return { up, down }
}

function newLocks(before: string[], after: string[]): boolean {
  return after.some((id) => !before.includes(id))
}

export function cuesForChange(prev: RoomState | null, next: RoomState): CueName[] {
  // First state of a page, or the placeholder before the first state arrives: no cues.
  if (!prev || prev.updatedAt === 0) return []

  const found = new Set<CueName>()

  // A player joins the lobby.
  if (next.players.some((player) => !prev.players.some((before) => before.id === player.id))) {
    found.add('pop')
  }

  // A game's intro starts.
  const before = introOf(prev)
  const after = introOf(next)
  after.forEach((now, index) => {
    if (now.status === 'transition' && now.index === 0 && before[index]!.status !== 'transition') found.add('sting')
  })

  // A round, clue or question opens.
  const wasPaused =
    prev.buzzer.status === 'buzzed' ||
    prev.streetScramble.status === 'buzzed' ||
    prev.focus.status === 'buzzed'
  const timerBefore = activeTimer(prev)
  const timerAfter = activeTimer(next)
  if (timerAfter && timerAfter.key !== timerBefore?.key && !wasPaused) found.add('go')
  if (prev.buzzer.status === 'idle' && next.buzzer.status === 'open') found.add('go')

  // A player buzzes.
  if (
    (prev.buzzer.status === 'open' && next.buzzer.status === 'buzzed') ||
    (prev.streetScramble.status === 'round' && next.streetScramble.status === 'buzzed') ||
    (prev.focus.status === 'round' && next.focus.status === 'buzzed')
  ) found.add('buzz')

  // The host marks an answer right or wrong.
  const right =
    (prev.buzzer.status === 'buzzed' && next.buzzer.status === 'correct') ||
    (prev.streetScramble.status === 'buzzed' && next.streetScramble.correctPlayerId !== null && prev.streetScramble.correctPlayerId === null) ||
    (prev.focus.status === 'buzzed' && next.focus.correctPlayerId !== null && prev.focus.correctPlayerId === null) ||
    next.emojiGang.results.some((result, index) => index >= prev.emojiGang.results.length && result.points > 0 && next.emojiGang.status === 'reveal' && prev.buzzer.status === 'buzzed') ||
    (next.theHeist.wordOutcomes.length > prev.theHeist.wordOutcomes.length && next.theHeist.wordOutcomes.at(-1) === 'correct')
  const wrong =
    (prev.buzzer.context === 'free' && prev.buzzer.status === 'buzzed' && newLocks(prev.buzzer.lockedPlayerIds, next.buzzer.lockedPlayerIds)) ||
    (prev.streetScramble.status === 'buzzed' && newLocks(prev.streetScramble.lockedPlayerIds, next.streetScramble.lockedPlayerIds)) ||
    (prev.focus.status === 'buzzed' && newLocks(prev.focus.lockedPlayerIds, next.focus.lockedPlayerIds)) ||
    next.emojiGang.results.some((result, index) => index >= prev.emojiGang.results.length && result.points < 0)
  if (right) found.add('chime')
  if (wrong) found.add('siren')
  if (next.theHeist.wordOutcomes.length > prev.theHeist.wordOutcomes.length && next.theHeist.wordOutcomes.at(-1) === 'passed') {
    found.add('skip')
  }

  // An answer or result is revealed.
  if (revealEntered(prev, next)) found.add('reveal')

  // Crew totals move.
  // Going dark and the reveal swap real amounts for relative ones (and back): not a change of money.
  const delta = prev.ledger.dark === next.ledger.dark ? crewDelta(prev, next) : { up: false, down: false }
  if (delta.up) found.add('cash')
  if (delta.down) found.add('thud')

  // Safe Cracker.
  for (const crew of crews) {
    const was = prev.safeCracker.crews[crew]
    const now = next.safeCracker.crews[crew]
    if (now.wrongAttempts > was.wrongAttempts) found.add('alarm')
    if (!was.open && now.open) found.add('clunk')
  }

  // Dye Pack: the tick is a loop (see activeLoops). Only the explosion is a cue.
  if (prev.dyePack.status !== 'boom' && next.dyePack.status === 'boom') found.add('boom')

  // The Alibi verdict.
  if (prev.alibi.status !== 'verdict' && next.alibi.status === 'verdict') {
    found.add(next.alibi.matched ? 'verdict-match' : 'verdict-mismatch')
  }

  // The Buy-In bets are sealed.
  if (prev.buyIn.status !== 'sealed' && next.buyIn.status === 'sealed') found.add('vault')

  // A police raid: the siren when it starts, one thud at the result.
  if (!(prev.step?.kind === 'raid' && prev.step.phase === 'on') && next.step?.kind === 'raid' && next.step.phase === 'on') found.add('siren')
  if (!(prev.step?.kind === 'raid' && prev.step.phase === 'result') && next.step?.kind === 'raid' && next.step.phase === 'result') found.add('thud')

  // The crowd bets pay (only when somebody bet: an empty bet never reaches the result phase).
  if (prev.crowdBet.phase !== 'result' && next.crowdBet.phase === 'result') found.add('cash')

  // The Switch: time to decide.
  if (prev.theSwitch.status !== 'decision' && next.theSwitch.status === 'decision') found.add('swell')

  // Night in numbers: one soft cue per tile. The take: the count-up cue.
  if (next.finale.status === 'numbers' && next.finale.numbers.length > prev.finale.numbers.length) found.add('tile')
  if (prev.finale.status !== 'take' && next.finale.status === 'take') found.add('count')

  // A vote opens (the stinger); it seals (the vault).
  if (prev.step?.phase !== 'vote' && next.step?.phase === 'vote') found.add('sting')
  if (prev.step?.phase !== 'sealed' && next.step?.phase === 'sealed') found.add('vault')

  // A Blackout cuts a crew's clock. A mole is unmasked in the finale.
  if (!blackoutIsLive(prev) && blackoutIsLive(next)) found.add('signal')
  if (
    !['molePink', 'moleCyan'].includes(prev.finale.status) &&
    ['molePink', 'moleCyan'].includes(next.finale.status)
  ) found.add('unmask')

  // Final verdict: the drum roll is a loop; the winner gets the jingle.
  if (prev.finale.status !== 'winner' && next.finale.status === 'winner') found.add('jingle')

  // Nothing but the song while a Vice FM clip plays.
  if (viceFmClipPlaying(next)) return []

  return PRIORITY.filter((name) => found.has(name)).slice(0, MAX_CUES_PER_CHANGE)
}
