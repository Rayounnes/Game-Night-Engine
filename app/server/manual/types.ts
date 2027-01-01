import type { RoomState } from '../../src/types.ts'

// What an outcome or a Suivant step may use. Nothing here needs an edit in server/index.ts.
export type ManualCtx = {
  state: RoomState
  // Runs a host event exactly as the host console would send it, e.g. fire('host:quiz-reveal').
  fire: (event: string, payload?: unknown) => void
  // Player-side actions from server/index.ts, run for a pretend player (see MANUAL_API in index.ts).
  // Example: ctx.api.recordQuizAnswer(playerId, 2). Returns what the real handler returns.
  api: Record<string, (...args: never[]) => unknown>
  // The 8 pretend players, in join order. Even positions are the pink crew, odd positions the cyan crew.
  playerIds: string[]
}

export type ManualOutcome = {
  id: string
  label: string // French, no wording that agrees with a player's gender
  short?: string // French, what the screen label says once this outcome is applied
  apply: (ctx: ManualCtx) => void
}

export type ManualScreen = {
  id: string // unique in the game, e.g. "quiz:question"
  label: string // French
  // True while this screen is on show. The first matching screen of the game wins.
  when: (state: RoomState) => boolean
  // What "Suivant" does on this screen. Leave it out when Suivant has nothing to do here.
  next?: (ctx: ManualCtx) => void
  // What can happen on this screen. Each outcome is one button.
  outcomes?: ManualOutcome[]
}

export type ManualGame = { screens: ManualScreen[] }
