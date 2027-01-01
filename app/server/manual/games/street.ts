// Street Scramble: the word shows with buzzers live, first buzz stops the clock, the host rules.
import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame, ManualOutcome } from '../types.ts'
import { crewOf, crewPlayer, endScreens, otherCrew } from './emoji.ts'

type Crew = 'pink' | 'cyan'
const g = (s: RoomState) => s.streetScramble
const buzz = (ctx: ManualCtx, crew: Crew) => {
  const id = crewPlayer(ctx, crew, g(ctx.state).lockedPlayerIds)
  if (id) (ctx.api.recordStreetBuzz as (id: string) => unknown)(id)
}
const wrongThenOther = (ctx: ManualCtx, thenRight: boolean) => {
  const crew = crewOf(ctx.state, g(ctx.state).buzzedPlayerId)
  ctx.fire('host:street-wrong')
  if (crew && g(ctx.state).status === 'round') buzz(ctx, otherCrew(crew))
  if (thenRight && g(ctx.state).status === 'buzzed') ctx.fire('host:street-correct')
}
const roundOutcomes: ManualOutcome[] = [
  { id: 'pink-buzz', label: 'Le crew rose buzze', apply: (ctx) => buzz(ctx, 'pink') },
  { id: 'cyan-buzz', label: 'Le crew cyan buzze', apply: (ctx) => buzz(ctx, 'cyan') },
  { id: 'timeout', label: 'Personne ne trouve, le temps s’écoule', apply: (ctx) => ctx.fire('host:street-reveal') },
]

const game: ManualGame = {
  screens: [
    { id: 'street:idle', label: 'Street Scramble prêt', when: (s) => g(s).status === 'idle', next: (ctx) => ctx.fire('host:street-start') },
    { id: 'street:transition', label: 'Écran d’attente avant le premier mot', when: (s) => g(s).status === 'transition', next: (ctx) => (ctx.api.openStreetScrambleRound as (i: number) => void)(0) },
    { id: 'street:round', label: 'Mot mélangé, buzzers ouverts', when: (s) => g(s).status === 'round', next: (ctx) => ctx.fire('host:street-reveal'), outcomes: roundOutcomes },
    {
      id: 'street:buzzed', label: 'Un crew a buzzé, l’hôte tranche', when: (s) => g(s).status === 'buzzed', next: (ctx) => ctx.fire('host:street-correct'),
      outcomes: [
        { id: 'right', label: 'Bonne réponse', apply: (ctx) => ctx.fire('host:street-correct') },
        { id: 'wrong', label: 'Mauvaise réponse, le mot reprend', apply: (ctx) => ctx.fire('host:street-wrong') },
        { id: 'wrong-then-other', label: 'Faux, puis l’autre crew buzze', apply: (ctx) => wrongThenOther(ctx, false) },
        { id: 'wrong-then-other-right', label: 'Faux, puis l’autre crew trouve', apply: (ctx) => wrongThenOther(ctx, true) },
        { id: 'reveal', label: 'Révéler le mot', apply: (ctx) => ctx.fire('host:street-reveal') },
      ],
    },
    ...endScreens({ prefix: 'street', game: (s) => ({ status: g(s).status, index: g(s).roundIndex, total: g(s).totalRounds }), next: ['host:street-next', 'Mot suivant'], scoreboard: 'host:street-scoreboard', finish: 'host:street-finish' }),
  ],
}

export default game
