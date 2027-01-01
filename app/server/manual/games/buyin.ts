// The Buy-In: each crew's banker bets on the next game. Outcomes set the bets and who wins them.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

type Crew = 'pink' | 'cyan'
const buyIn = (s: RoomState) => s.buyIn

function bet(ctx: ManualCtx, team: Crew, amount: (cap: number, step: number) => number) {
  const game = buyIn(ctx.state)
  const banker = game.bankerIds[team]
  if (!banker) return
  const cap = game.caps[team]
  const raw = amount(cap, game.step)
  const value = Math.max(0, Math.min(cap, Math.floor(raw / game.step) * game.step))
  ;(ctx.api.placeBuyInBet as (id: string, amount: number) => unknown)(banker, value)
}
const allIn = (cap: number) => cap
const low = (_cap: number, step: number) => step
const half = (cap: number) => cap / 2
const none = () => 0
function bets(p: (cap: number, step: number) => number, c: (cap: number, step: number) => number) {
  return (ctx: ManualCtx) => {
    bet(ctx, 'pink', p)
    bet(ctx, 'cyan', c)
    if (buyIn(ctx.state).status === 'betting') ctx.fire('host:buyin-close')
  }
}
// Shortcut for the test: skip playing the next game. One crew earns 500 $ more, then bets are paid.
function settle(winner: Crew | null) {
  return (ctx: ManualCtx) => {
    ctx.fire('host:buyin-continue')
    if (winner) (ctx.api.addCrewPoints as (team: Crew, points: number) => void)(winner, 500)
    ;(ctx.api.settleBuyIn as () => void)()
    ;(ctx.api.updateState as () => void)()
  }
}

const game: ManualGame = {
  screens: [
    {
      id: 'buyin:idle',
      label: 'Mises prêtes',
      when: (s) => buyIn(s).status === 'idle',
      next: (ctx) => ctx.fire('host:buyin-start'),
      outcomes: [
        {
          id: 'start-rich',
          label: 'Démarrer avec 1000 $ de plus par crew',
          apply: (ctx) => {
            const add = ctx.api.addCrewPoints as (team: Crew, points: number) => void
            add('pink', 1000)
            add('cyan', 1000)
            ctx.fire('host:buyin-start')
          },
        },
      ],
    },
    {
      id: 'buyin:betting',
      label: 'Mises ouvertes',
      when: (s) => buyIn(s).status === 'betting',
      next: (ctx) => ctx.fire('host:buyin-close'),
      outcomes: [
        { id: 'all-in', label: 'Les deux crews font tapis', apply: bets(allIn, allIn) },
        { id: 'high-low', label: 'Rose mise tout, cyan mise peu', apply: bets(allIn, low) },
        { id: 'low-high', label: 'Rose mise peu, cyan mise tout', apply: bets(low, allIn) },
        { id: 'half', label: 'Les deux misent la moitié', apply: bets(half, half) },
        { id: 'zero', label: 'Les deux misent 0 $', apply: bets(none, none) },
        { id: 'pink-only', label: 'Seul rose mise, cyan ne répond pas', apply: (ctx) => { bet(ctx, 'pink', allIn); ctx.fire('host:buyin-close') } },
        { id: 'timeout', label: 'Le temps s’écoule, aucune mise', apply: (ctx) => ctx.fire('host:buyin-close') },
      ],
    },
    {
      id: 'buyin:sealed',
      label: 'Mises scellées',
      when: (s) => buyIn(s).status === 'sealed',
      // Suivant plays the next game for real; the bets are paid when it ends.
      next: (ctx) => ctx.fire('host:buyin-continue'),
      outcomes: [
        { id: 'pink-wins', label: 'Raccourci : rose gagne le jeu suivant', apply: settle('pink') },
        { id: 'cyan-wins', label: 'Raccourci : cyan gagne le jeu suivant', apply: settle('cyan') },
        { id: 'tie', label: 'Raccourci : égalité au jeu suivant', apply: settle(null) },
      ],
    },
    // After the shortcut the segment is already the next game; the engine's Suivant closes the payout.
    { id: 'buyin:payout', label: 'Résultat des mises', when: (s) => buyIn(s).status === 'payout', next: (ctx) => ctx.fire('host:buyin-dismiss') },
  ],
}

export default game
