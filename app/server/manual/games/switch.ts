// The Switch: an insider bluffs about a bag, the decider keeps or swaps. Whoever ends with the money wins.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

const evenCrews = (s: RoomState) => s.players.filter((p) => p.team === 'pink').length === s.players.filter((p) => p.team === 'cyan').length
const call = (ctx: ManualCtx, name: string, ...args: unknown[]) => (ctx.api[name] as (...a: unknown[]) => unknown)(...args)
const decide = (ctx: ManualCtx, choice: 'keep' | 'switch') => ctx.fire('host:switch-decide', choice)
// The insider keeps the money when the choice matches the bag: money + keep, or empty + swap.
const insiderWins = (ctx: ManualCtx) => decide(ctx, ctx.state.theSwitch.insiderBag === 'money' ? 'keep' : 'switch')
const deciderWins = (ctx: ManualCtx) => decide(ctx, ctx.state.theSwitch.insiderBag === 'money' ? 'switch' : 'keep')

// Every pretend player outside the duel bets the same way.
function crowdBets(ctx: ManualCtx, pick: (position: number) => 'insider' | 'decider') {
  const duel = [ctx.state.theSwitch.insiderId, ctx.state.theSwitch.deciderId]
  ctx.playerIds.filter((id) => !duel.includes(id)).forEach((id, position) => call(ctx, 'placeCrowdBet', id, pick(position)))
}

const game: ManualGame = {
  screens: [
    // The real game starts only with two crews of the same size (odd player counts refuse). Manual mode says so instead of doing nothing.
    { id: 'switch:idle', label: 'The Switch prêt', when: (s) => s.theSwitch.status === 'idle' && evenCrews(s), next: (ctx) => ctx.fire('host:switch-start') },
    { id: 'switch:idle-uneven', label: 'The Switch ne démarre pas : les deux crews n’ont pas la même taille (nombre pair de joueurs requis)', when: (s) => s.theSwitch.status === 'idle' },
    {
      id: 'switch:transition',
      label: 'Écran d’attente avant le premier duel',
      when: (s) => s.theSwitch.status === 'transition',
      next: (ctx) => call(ctx, 'prepareTheSwitchRound', 0),
    },
    {
      id: 'switch:setup',
      label: 'Duel prêt : l’initié regarde son sac',
      when: (s) => s.theSwitch.status === 'setup',
      next: (ctx) => ctx.fire('host:switch-start-bluff'),
    },
    {
      id: 'switch:bluff',
      label: 'Bluff en cours, paris du public ouverts',
      when: (s) => s.theSwitch.status === 'bluff',
      next: (ctx) => ctx.fire('host:switch-end-bluff'),
      outcomes: [
        { id: 'bets-insider', label: 'Le public parie sur l’initié', apply: (ctx) => crowdBets(ctx, () => 'insider') },
        { id: 'bets-decider', label: 'Le public parie sur le décideur', apply: (ctx) => crowdBets(ctx, () => 'decider') },
        { id: 'bets-split', label: 'Le public se partage', apply: (ctx) => crowdBets(ctx, (p) => (p % 2 === 0 ? 'insider' : 'decider')) },
        { id: 'bluff-timeout', label: 'Le temps du bluff s’écoule', apply: (ctx) => ctx.fire('host:switch-end-bluff') },
      ],
    },
    {
      id: 'switch:decision',
      label: 'Le décideur choisit',
      when: (s) => s.theSwitch.status === 'decision',
      next: (ctx) => decide(ctx, 'keep'),
      outcomes: [
        { id: 'keep', label: 'Garder les sacs', apply: (ctx) => decide(ctx, 'keep') },
        { id: 'swap', label: 'Échanger les sacs', apply: (ctx) => decide(ctx, 'switch') },
        { id: 'bluff-works', label: 'Bluff réussi : l’initié garde l’argent', apply: insiderWins },
        { id: 'bluff-fails', label: 'Bluff raté : le décideur prend l’argent', apply: deciderWins },
      ],
    },
    {
      id: 'switch:result',
      label: 'Résultat du duel',
      when: (s) => s.theSwitch.status === 'result',
      next: (ctx) => ctx.fire('host:switch-next'),
    },
    {
      id: 'switch:scoreboard',
      label: 'Scores de The Switch',
      when: (s) => s.theSwitch.status === 'scoreboard',
      next: (ctx) => ctx.fire('host:switch-finish'),
    },
  ],
}

export default game
