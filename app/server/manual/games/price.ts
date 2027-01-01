// Vice Price: each player guesses a price. Closest without going over wins; over the price scores nothing.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

const isMini = (s: RoomState) => s.settings.miniSegments.includes(s.showFlow.currentSegment)
const isLast = (s: RoomState) => s.vicePrice.roundIndex === s.vicePrice.totalRounds - 1
const euros = (cents: number) => (Math.max(1, Math.round(cents)) / 100).toFixed(2).replace('.', ',')

// Every pretend player guesses. guess(position, priceCents) gives cents, or null for no answer.
function everyoneGuesses(ctx: ManualCtx, guess: (position: number, price: number) => number | null) {
  const price = (ctx.api.vicePriceCents as () => number | null)()
  if (price == null) return
  ctx.playerIds.forEach((id, position) => {
    const cents = guess(position, price)
    if (cents != null) (ctx.api.recordVicePriceGuess as (id: string, guess: string) => unknown)(id, euros(cents))
  })
  if (ctx.state.vicePrice.status === 'round') ctx.fire('host:price-reveal')
}

const game: ManualGame = {
  screens: [
    { id: 'price:idle', label: 'Vice Price prêt', when: (s) => s.vicePrice.status === 'idle', next: (ctx) => ctx.fire('host:price-start') },
    {
      id: 'price:transition',
      label: 'Écran d’attente avant le produit',
      when: (s) => s.vicePrice.status === 'transition',
      next: (ctx) => (ctx.api.openVicePriceRound as (index: number) => void)(ctx.state.vicePrice.roundIndex),
    },
    {
      id: 'price:round',
      label: 'Produit affiché, les joueurs devinent',
      when: (s) => s.vicePrice.status === 'round',
      next: (ctx) => ctx.fire('host:price-reveal'),
      outcomes: [
        { id: 'exact', label: 'Un joueur trouve le prix exact', apply: (ctx) => everyoneGuesses(ctx, (p, price) => (p === 0 ? price : price * (0.5 - p * 0.05))) },
        { id: 'close', label: 'Tout le monde est proche, en dessous', apply: (ctx) => everyoneGuesses(ctx, (p, price) => price * (0.97 - p * 0.01)) },
        { id: 'far', label: 'Tout le monde est loin, en dessous', apply: (ctx) => everyoneGuesses(ctx, (p, price) => price * (0.2 - p * 0.02)) },
        { id: 'over', label: 'Tout le monde dépasse le prix', apply: (ctx) => everyoneGuesses(ctx, (p, price) => price * (1.2 + p * 0.1)) },
        { id: 'mixed', label: 'Moitié en dessous, moitié au-dessus', apply: (ctx) => everyoneGuesses(ctx, (p, price) => (p % 2 === 0 ? price * (0.9 - p * 0.05) : price * 1.5)) },
        { id: 'some-missing', label: 'La moitié ne répond pas', apply: (ctx) => everyoneGuesses(ctx, (p, price) => (p < 4 ? price * (0.9 - p * 0.1) : null)) },
        { id: 'timeout', label: 'Personne ne répond (temps écoulé)', apply: (ctx) => ctx.fire('host:price-reveal') },
      ],
    },
    { id: 'price:reveal-next', label: 'Prix révélé', when: (s) => s.vicePrice.status === 'reveal' && !isLast(s), next: (ctx) => ctx.fire('host:price-next') },
    { id: 'price:reveal-last-mini', label: 'Dernier prix révélé', when: (s) => s.vicePrice.status === 'reveal' && isMini(s), next: (ctx) => ctx.fire('host:price-finish') },
    { id: 'price:reveal-last', label: 'Dernier prix révélé', when: (s) => s.vicePrice.status === 'reveal', next: (ctx) => ctx.fire('host:price-scoreboard') },
    { id: 'price:scoreboard', label: 'Classement Vice Price', when: (s) => s.vicePrice.status === 'scoreboard', next: (ctx) => ctx.fire('host:price-finish') },
  ],
}

export default game
