import type { RoomState } from '../../src/types.ts'
import type { ManualScreen } from './types.ts'

export type AdvanceStep = {
  status: string
  event: string
  label: string
  payload?: unknown
  // Extra condition on the game state, e.g. the last round.
  only?: (game: Record<string, unknown>, state: RoomState) => boolean
}

const isLast = (game: Record<string, unknown>) => {
  const index = (game.roundIndex ?? game.clueIndex) as number
  const total = (game.totalRounds ?? game.totalClues) as number
  return index === total - 1
}
const isMini = (state: RoomState) => state.settings.miniSegments.includes(state.showFlow.currentSegment)

// Steps for the usual round game: start, a live state, reveal, next round, scoreboard, finish.
export function roundSteps(p: { start: string; live: [string, string, string][]; reveal: string; next: [string, string]; scoreboard: string; finish: string; revealStatus?: string }): AdvanceStep[] {
  const reveal = p.revealStatus ?? 'reveal'
  return [
    { status: 'idle', event: p.start, label: 'Démarrer' },
    ...p.live.map(([status, event, label]): AdvanceStep => ({ status, event, label })),
    { status: reveal, event: p.next[0], label: p.next[1], only: (g) => !isLast(g) },
    { status: reveal, event: p.finish, label: 'Continuer vers le jeu suivant', only: (g, s) => isLast(g) && isMini(s) },
    { status: reveal, event: p.scoreboard, label: 'Afficher le classement', only: (g, s) => isLast(g) && !isMini(s) },
    { status: 'scoreboard', event: p.finish, label: 'Continuer vers le jeu suivant' },
  ]
}

// One screen per step, Suivant fires the step's host event, no outcomes.
export function advanceOnly(slot: keyof RoomState, steps: AdvanceStep[]): { screens: ManualScreen[] } {
  return {
    screens: steps.map((step, index) => ({
      id: `${String(slot)}:${step.status}:${index}`,
      label: step.label,
      when: (state) => {
        const game = state[slot] as unknown as Record<string, unknown>
        return game.status === step.status && (!step.only || step.only(game, state))
      },
      next: (ctx) => ctx.fire(step.event, step.payload),
    })),
  }
}
