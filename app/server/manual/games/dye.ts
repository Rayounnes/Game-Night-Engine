// Dye Pack: the bag passes crew to crew on each right answer; whoever holds it at the boom loses points.
import type { ManualCtx, ManualGame } from '../types.ts'

const call = (ctx: ManualCtx, name: string, ...args: unknown[]) => (ctx.api[name] as (...a: unknown[]) => unknown)(...args)
const lastRound = (ctx: ManualCtx) => ctx.state.dyePack.roundIndex >= ctx.state.dyePack.totalRounds - 1

function passThenBoom(ctx: ManualCtx, passes: number) {
  for (let index = 0; index < passes; index += 1) ctx.fire('host:dye-accept')
  ctx.fire('host:dye-explode')
}

const game: ManualGame = {
  screens: [
    { id: 'dye:idle', label: 'Dye Pack prêt', when: (s) => s.dyePack.status === 'idle', next: (ctx) => ctx.fire('host:dye-start') },
    {
      id: 'dye:transition',
      label: 'Écran d’attente avant le premier sac',
      when: (s) => s.dyePack.status === 'transition',
      next: (ctx) => call(ctx, 'prepareDyeRound', 0),
    },
    {
      id: 'dye:ready',
      label: 'Thème affiché, sac prêt',
      when: (s) => s.dyePack.status === 'ready',
      next: (ctx) => ctx.fire('host:dye-launch'),
    },
    {
      id: 'dye:live',
      label: 'Sac en jeu',
      when: (s) => s.dyePack.status === 'live',
      next: (ctx) => ctx.fire('host:dye-explode'),
      outcomes: [
        { id: 'pass', label: 'Bonne réponse : le sac passe à l’autre crew', apply: (ctx) => ctx.fire('host:dye-accept') },
        { id: 'boom-now', label: 'Pas de réponse : le sac explose tout de suite', apply: (ctx) => ctx.fire('host:dye-explode') },
        { id: 'boom-1', label: 'Une passe puis boom (crew d’en face touché)', apply: (ctx) => passThenBoom(ctx, 1) },
        { id: 'boom-2', label: 'Deux passes puis boom (crew de départ touché)', apply: (ctx) => passThenBoom(ctx, 2) },
        { id: 'boom-5', label: 'Longue série : cinq passes puis boom', apply: (ctx) => passThenBoom(ctx, 5) },
      ],
    },
    {
      id: 'dye:boom',
      label: 'Boom : le crew touché perd des points',
      when: (s) => s.dyePack.status === 'boom',
      // In a mini, the last boom ends the game (dye-next does nothing there); otherwise the scoreboard comes first.
      next: (ctx) => {
        ctx.fire('host:dye-next')
        if (lastRound(ctx) && ctx.state.dyePack.status === 'boom') ctx.fire('host:dye-finish')
      },
    },
    {
      id: 'dye:scoreboard',
      label: 'Scores de Dye Pack',
      when: (s) => s.dyePack.status === 'scoreboard',
      next: (ctx) => ctx.fire('host:dye-finish'),
    },
  ],
}

export default game
