// Safe Cracker: each crew types its code on a phone. Outcomes open, miss or leave each safe.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

type Crew = 'pink' | 'cyan'
const safe = (s: RoomState) => s.safeCracker
const isLast = (s: RoomState) => safe(s).roundIndex === safe(s).totalRounds - 1
const isMini = (s: RoomState) => s.settings.miniSegments.includes(s.showFlow.currentSegment)

function member(ctx: ManualCtx, team: Crew): string | undefined {
  return ctx.state.players.find((p) => p.team === team && ctx.playerIds.includes(p.id))?.id
}
function type(ctx: ManualCtx, team: Crew, right: boolean) {
  const id = member(ctx, team)
  const code = safe(ctx.state).hostCodes?.[team]
  if (!id || !code) return
  const wrong = safe(ctx.state).kind === 'word' ? (code === 'ZZZZ' ? 'YYYY' : 'ZZZZ') : (code === '0000' ? '1111' : '0000')
  ;(ctx.api.recordSafeCode as (id: string, code: string) => unknown)(id, right ? code : wrong)
}
// Reveals when the round is still open (both crews opening reveals by itself).
const reveal = (ctx: ManualCtx) => { if (safe(ctx.state).status === 'round') ctx.fire('host:safe-reveal') }

const game: ManualGame = {
  screens: [
    { id: 'safe:idle', label: 'Coffres prêts', when: (s) => safe(s).status === 'idle', next: (ctx) => ctx.fire('host:safe-start') },
    {
      id: 'safe:transition',
      label: 'Écran d’attente avant le coffre',
      when: (s) => safe(s).status === 'transition',
      next: (ctx) => (ctx.api.prepareSafeRound as (index: number) => void)(0),
    },
    {
      id: 'safe:round',
      label: 'Coffre en cours',
      when: (s) => safe(s).status === 'round',
      next: (ctx) => ctx.fire('host:safe-reveal'),
      outcomes: [
        { id: 'pink-first', label: 'Rose ouvre en premier, cyan ensuite', apply: (ctx) => { type(ctx, 'pink', true); type(ctx, 'cyan', true) } },
        { id: 'cyan-first', label: 'Cyan ouvre en premier, rose ensuite', apply: (ctx) => { type(ctx, 'cyan', true); type(ctx, 'pink', true) } },
        { id: 'pink-only', label: 'Seul le crew rose ouvre', apply: (ctx) => { type(ctx, 'pink', true); reveal(ctx) } },
        { id: 'cyan-only', label: 'Seul le crew cyan ouvre', apply: (ctx) => { type(ctx, 'cyan', true); reveal(ctx) } },
        { id: 'pink-wrong', label: 'Rose tape un faux code (clavier bloqué)', apply: (ctx) => type(ctx, 'pink', false) },
        { id: 'cyan-wrong', label: 'Cyan tape un faux code (clavier bloqué)', apply: (ctx) => type(ctx, 'cyan', false) },
        { id: 'nobody', label: 'Le temps s’écoule, personne n’ouvre', apply: reveal },
      ],
    },
    { id: 'safe:reveal', label: 'Codes révélés', when: (s) => safe(s).status === 'reveal' && !isLast(s), next: (ctx) => ctx.fire('host:safe-next') },
    { id: 'safe:reveal-last-mini', label: 'Dernier coffre révélé', when: (s) => safe(s).status === 'reveal' && isMini(s), next: (ctx) => ctx.fire('host:safe-finish') },
    { id: 'safe:reveal-last', label: 'Dernier coffre révélé', when: (s) => safe(s).status === 'reveal', next: (ctx) => ctx.fire('host:safe-scoreboard') },
    { id: 'safe:scoreboard', label: 'Classement', when: (s) => safe(s).status === 'scoreboard', next: (ctx) => ctx.fire('host:safe-finish') },
  ],
}

export default game
