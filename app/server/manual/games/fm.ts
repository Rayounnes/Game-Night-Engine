// Vice FM: a song plays, a player buzzes, the host judges. Wrong locks that player and the song goes on.
import type { ManualCtx, ManualGame } from '../types.ts'

type Crew = 'pink' | 'cyan'
const call = (ctx: ManualCtx, name: string, ...args: unknown[]) => (ctx.api[name] as (...a: unknown[]) => unknown)(...args)

// First pretend player of that crew who has not tried this song yet.
function freePlayer(ctx: ManualCtx, crew: Crew): string | undefined {
  const locked = ctx.state.viceFm.lockedPlayerIds
  return ctx.state.players.find((p) => p.team === crew && ctx.playerIds.includes(p.id) && !locked.includes(p.id))?.id
}
function buzz(ctx: ManualCtx, crew: Crew) {
  const id = freePlayer(ctx, crew)
  if (id) call(ctx, 'recordFmBuzz', id)
}
const other = (ctx: ManualCtx): Crew => {
  const id = ctx.state.viceFm.buzzedPlayerId
  return ctx.state.players.find((p) => p.id === id)?.team === 'pink' ? 'cyan' : 'pink'
}
const lastRound = (ctx: ManualCtx) => ctx.state.viceFm.roundIndex >= ctx.state.viceFm.totalRounds - 1

const game: ManualGame = {
  screens: [
    { id: 'fm:idle', label: 'Vice FM prêt', when: (s) => s.viceFm.status === 'idle', next: (ctx) => ctx.fire('host:fm-start') },
    {
      id: 'fm:transition',
      label: 'Écran d’attente avant la première chanson',
      when: (s) => s.viceFm.status === 'transition',
      next: (ctx) => call(ctx, 'openViceFmRound', 0),
    },
    {
      id: 'fm:round',
      label: 'Chanson en cours, buzzers ouverts',
      when: (s) => s.viceFm.status === 'round',
      next: (ctx) => ctx.fire('host:fm-reveal'),
      outcomes: [
        { id: 'pink-buzz', label: 'Le crew rose buzze', apply: (ctx) => buzz(ctx, 'pink') },
        { id: 'cyan-buzz', label: 'Le crew cyan buzze', apply: (ctx) => buzz(ctx, 'cyan') },
        { id: 'pink-right', label: 'Le crew rose buzze et trouve', apply: (ctx) => { buzz(ctx, 'pink'); ctx.fire('host:fm-correct') } },
        { id: 'cyan-right', label: 'Le crew cyan buzze et trouve', apply: (ctx) => { buzz(ctx, 'cyan'); ctx.fire('host:fm-correct') } },
        { id: 'nobody', label: 'Personne ne trouve : le temps s’écoule', apply: (ctx) => ctx.fire('host:fm-reveal') },
      ],
    },
    {
      id: 'fm:buzzed',
      label: 'Buzz : l’animateur juge la réponse',
      when: (s) => s.viceFm.status === 'buzzed',
      next: (ctx) => ctx.fire('host:fm-correct'),
      outcomes: [
        { id: 'right', label: 'Bonne réponse', apply: (ctx) => ctx.fire('host:fm-correct') },
        { id: 'wrong', label: 'Mauvaise réponse : la chanson reprend', apply: (ctx) => ctx.fire('host:fm-wrong') },
        {
          id: 'wrong-other-buzz',
          label: 'Faux, puis l’autre crew buzze',
          apply: (ctx) => { const crew = other(ctx); ctx.fire('host:fm-wrong'); if (ctx.state.viceFm.status === 'round') buzz(ctx, crew) },
        },
        {
          id: 'wrong-other-right',
          label: 'Faux, puis l’autre crew trouve',
          apply: (ctx) => {
            const crew = other(ctx)
            ctx.fire('host:fm-wrong')
            if (ctx.state.viceFm.status !== 'round') return
            buzz(ctx, crew)
            ctx.fire('host:fm-correct')
          },
        },
        { id: 'skip', label: 'L’animateur passe : chanson révélée sans points', apply: (ctx) => ctx.fire('host:fm-reveal') },
      ],
    },
    {
      id: 'fm:reveal',
      label: 'Chanson révélée',
      when: (s) => s.viceFm.status === 'reveal',
      // fm-next shows the scoreboard after the last song; in a mini it does nothing there, so finish.
      next: (ctx) => {
        ctx.fire('host:fm-next')
        if (lastRound(ctx) && ctx.state.viceFm.status === 'reveal') ctx.fire('host:fm-finish')
      },
    },
    {
      id: 'fm:scoreboard',
      label: 'Scores de Vice FM',
      when: (s) => s.viceFm.status === 'scoreboard',
      next: (ctx) => ctx.fire('host:fm-finish'),
    },
  ],
}

export default game
