// Crew amounts are stored as points and shown as money: one point is $100.
// Every place that prints a crew amount uses these functions. The quiz is the exception:
// it ranks single players before crews exist, and keeps its points.
import type { CrewId, RoomState } from './types'

export const DOLLARS_PER_POINT = 100

// 500 -> "$50K", 25 -> "$2.5K", 12000 -> "$1.2M", 12750 -> "$1.275M", -250 -> "−$25K", 0 -> "$0".
export function formatMoney(points: number, options: { sign?: boolean } = {}): string {
  const dollars = Math.round(points) * DOLLARS_PER_POINT
  const magnitude = Math.abs(dollars)
  let body: string
  // Millions keep the thousands: two crews at $1.24M and $1.16M must not both read "$1.2M"
  // on the final reveal.
  if (magnitude >= 1_000_000) body = `${Math.round(magnitude / 1_000) / 1_000}M`
  else if (magnitude >= 1_000) body = `${trim(magnitude / 1_000)}K`
  else body = String(magnitude)
  if (dollars < 0) return `−$${body}`
  if (options.sign && dollars > 0) return `+$${body}`
  return `$${body}`
}

// One decimal at most, and none when it is zero: 1.2, 2.5, 50.
function trim(value: number): string {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

// A total while it counts up. Each range keeps one width so the figure does not flicker:
// whole thousands below a million ("$511K"), two decimals above ("$1.27M"). It rounds down,
// so a climbing figure never shows more than the total it is heading for.
export function formatMoneyClimbing(points: number): string {
  const dollars = Math.abs(Math.round(points)) * DOLLARS_PER_POINT
  if (dollars < 1_000) return '$0'
  const sign = points < 0 ? '−' : ''
  if (dollars >= 1_000_000) return `${sign}$${(Math.floor(dollars / 10_000) / 100).toFixed(2)}M`
  return `${sign}$${Math.floor(dollars / 1_000)}K`
}

// A gain or a loss with its sign: "+$12.5K", "−$100K". Zero has no sign.
export function formatMoneyDelta(points: number): string {
  return formatMoney(points, { sign: true })
}

// Admin fields show thousands of dollars (50 means $50K) and store points.
export function pointsToThousands(points: number): number {
  return (points * DOLLARS_PER_POINT) / 1000
}

export function thousandsToPoints(thousands: number): number {
  return Math.round((thousands * 1000) / DOLLARS_PER_POINT)
}

// What a sealed total looks like: the footprint of an amount, so nothing jumps when it is revealed.
export const SEALED_MARK = '$•••'

// The one way a screen a player can see gets a crew total. While the ledger is dark the server only
// sends amounts relative to the moment it went dark, so this returns null instead of a wrong total.
export function crewTotal(state: RoomState, crew: CrewId): number | null {
  if (state.ledger.dark) return null
  return state.players
    .filter((player) => player.team === crew)
    .reduce((total, player) => total + player.teamScore, 0)
}

export function crewTotalText(state: RoomState, crew: CrewId | null): string {
  if (!crew) return SEALED_MARK
  const total = crewTotal(state, crew)
  return total === null ? SEALED_MARK : formatMoney(total)
}

// Heading of a ledger screen: the dark word while the totals are sealed.
export function ledgerTitle(state: RoomState): string {
  return state.ledger.dark ? state.settings.labels.dark : state.settings.labels.ledger
}

// "Heist Fund" until The Heist is finished, "Final Take" after. Without The Heist in the
// show order, the fund runs until the finale.
export function crewTotalLabel(state: RoomState): string {
  const { labels, sequence } = state.settings
  if (state.ledger.dark) return labels.dark
  if (state.finale.status !== 'idle' || state.showFlow.finished) return labels.take
  const heistIndex = sequence.indexOf('heist')
  if (heistIndex < 0) return labels.fund
  const index = state.showFlow.currentIndex
  if (index > heistIndex || (index === heistIndex && (state.theHeist.completed || state.theHeist.status === 'scoreboard'))) return labels.take
  return labels.fund
}

export function crewWord(state: RoomState, upper = false): string {
  return upper ? state.settings.labels.crew.toUpperCase() : state.settings.labels.crew
}

// The crew a player counts with in the final verdict: the one they really worked for once a mole
// has been unmasked, the one they play in otherwise.
export function finalCrewOf(state: RoomState, player: { id: string; team: CrewId | null }): CrewId | null {
  return state.finale.moleReveals.find((reveal) => reveal.playerId === player.id)?.realCrew ?? player.team
}
