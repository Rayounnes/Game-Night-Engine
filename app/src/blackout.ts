import type { CrewId, RoomState } from './types'

// A Blackout shortens one round for one crew. The server enforces it (it refuses that crew's answers
// after the shorter deadline) and sends only the crew, the seconds, the game and the round. A phone
// of the hit crew shows the shorter clock: this returns the state with that game's duration reduced.
// The Heist is not touched here: its turn itself is shorter, and the server already says so.
export function phoneClockState(state: RoomState, team: CrewId | null): RoomState {
  const hit = state.blackout
  if (!hit || !team || hit.team !== team) return state
  const cut = Math.round(hit.seconds * 1000)
  switch (hit.segment) {
    case 'wanted':
      if (state.mostWanted.status !== 'round' || state.mostWanted.roundIndex !== hit.roundIndex) return state
      return { ...state, mostWanted: { ...state.mostWanted, durationMs: state.mostWanted.durationMs - cut } }
    case 'price':
      if (state.vicePrice.status !== 'round' || state.vicePrice.roundIndex !== hit.roundIndex) return state
      return { ...state, vicePrice: { ...state.vicePrice, durationMs: state.vicePrice.durationMs - cut } }
    case 'bar':
      if (state.barOuPasBar.status !== 'round' || state.barOuPasBar.roundIndex !== hit.roundIndex) return state
      return { ...state, barOuPasBar: { ...state.barOuPasBar, durationMs: state.barOuPasBar.durationMs - cut } }
    case 'fm':
      if (state.viceFm.status !== 'round' || state.viceFm.roundIndex !== hit.roundIndex) return state
      return { ...state, viceFm: { ...state.viceFm, durationMs: state.viceFm.durationMs - cut } }
    case 'safe':
      if (state.safeCracker.status !== 'round' || state.safeCracker.roundIndex !== hit.roundIndex) return state
      return { ...state, safeCracker: { ...state.safeCracker, durationMs: state.safeCracker.durationMs - cut } }
    default:
      return state
  }
}

// True while the round the hit applies to is running. The TV shows SIGNAL COMPROMISED during it.
export function blackoutIsLive(state: RoomState): boolean {
  const hit = state.blackout
  if (!hit) return false
  switch (hit.segment) {
    case 'wanted': return state.mostWanted.status === 'round' && state.mostWanted.roundIndex === hit.roundIndex
    case 'price': return state.vicePrice.status === 'round' && state.vicePrice.roundIndex === hit.roundIndex
    case 'bar': return state.barOuPasBar.status === 'round' && state.barOuPasBar.roundIndex === hit.roundIndex
    case 'fm': return state.viceFm.status === 'round' && state.viceFm.roundIndex === hit.roundIndex
    case 'safe': return state.safeCracker.status === 'round' && state.safeCracker.roundIndex === hit.roundIndex
    case 'heist': return state.theHeist.status === 'turn' && state.theHeist.turnIndex === hit.roundIndex
    default: return false
  }
}
