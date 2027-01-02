import type { RoomState } from '../../../src/types.ts'
import type { ManualCtx, ManualGame } from '../types.ts'

const heist = (s: RoomState) => s.theHeist

// The Heist: one duo keeps the word. Each miss means another clue, for less money.
// Plays one clue, then the answer.
function attempt(ctx: ManualCtx, answer: 'correct' | 'wrong') {
  if (!heist(ctx.state).clueGiven) ctx.fire('host:heist-clue')
  ctx.fire(answer === 'correct' ? 'host:heist-correct' : 'host:heist-wrong')
}
function missesThen(misses: number, end: 'correct' | 'wrong' | null) {
  return (ctx: ManualCtx) => {
    for (let i = 0; i < misses && heist(ctx.state).status === 'turn'; i += 1) attempt(ctx, 'wrong')
    if (end && heist(ctx.state).status === 'turn') attempt(ctx, end)
  }
}
function allMisses(ctx: ManualCtx) {
  for (let i = 0; i < 20 && heist(ctx.state).status === 'turn'; i += 1) attempt(ctx, 'wrong')
}

const endOutcomes = [
  { id: 'lost', label: 'Tous les indices ratés, mot perdu', apply: allMisses },
  { id: 'foul', label: 'Faute du guide, mot perdu', apply: (ctx: ManualCtx) => ctx.fire('host:heist-foul') },
  { id: 'drop', label: 'Temps écoulé, mot perdu', apply: (ctx: ManualCtx) => ctx.fire('host:heist-end-turn') },
]
const turnOutcomes = [
  { id: 'found-first', label: 'Trouvé au 1er indice', apply: missesThen(0, 'correct') },
  { id: 'found-second', label: 'Trouvé au 2e indice', apply: missesThen(1, 'correct') },
  { id: 'found-third', label: 'Trouvé au 3e indice', apply: missesThen(2, 'correct') },
  { id: 'miss', label: 'Indice raté, un autre indice', apply: missesThen(1, null) },
  ...endOutcomes,
]

const game: ManualGame = {
  screens: [
    { id: 'heist:idle', label: 'Casse prêt', when: (s) => heist(s).status === 'idle', next: (ctx) => ctx.fire('host:heist-start') },
    {
      id: 'heist:transition',
      label: 'Écran d’attente avant le premier mot',
      when: (s) => heist(s).status === 'transition',
      next: (ctx) => (ctx.api.prepareTheHeistTurn as (index: number) => void)(0),
    },
    { id: 'heist:setup', label: 'Guide et devin choisis', when: (s) => heist(s).status === 'setup', next: (ctx) => ctx.fire('host:heist-start-turn') },
    {
      id: 'heist:clue',
      label: 'Mot en jeu, le guide donne un indice',
      when: (s) => heist(s).status === 'turn' && !heist(s).clueGiven,
      next: (ctx) => ctx.fire('host:heist-clue'),
      outcomes: turnOutcomes,
    },
    {
      id: 'heist:answer',
      label: 'Indice donné, le devin répond',
      when: (s) => heist(s).status === 'turn',
      next: (ctx) => ctx.fire('host:heist-correct'),
      outcomes: [
        { id: 'correct', label: 'Bonne réponse', apply: (ctx) => ctx.fire('host:heist-correct') },
        { id: 'wrong', label: 'Mauvaise réponse, indice suivant', apply: (ctx) => ctx.fire('host:heist-wrong') },
        ...endOutcomes,
      ],
    },
    { id: 'heist:summary', label: 'Mot révélé', when: (s) => heist(s).status === 'summary', next: (ctx) => ctx.fire('host:heist-next') },
    { id: 'heist:scoreboard', label: 'Classement', when: (s) => heist(s).status === 'scoreboard', next: (ctx) => ctx.fire('host:heist-finish') },
  ],
}

export default game
