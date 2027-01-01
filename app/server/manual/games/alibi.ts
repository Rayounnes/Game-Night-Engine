// The Alibi: two suspects of one crew answer the same question apart. The host says if the stories match.
import type { ManualCtx, ManualGame } from '../types.ts'

// Each suspect answers. text(position) gives the answer, or null for no answer.
function suspectsAnswer(ctx: ManualCtx, text: (position: number) => string | null) {
  ctx.state.alibi.suspectIds.forEach((id, position) => {
    const answer = text(position)
    if (answer != null) (ctx.api.recordAlibiAnswer as (id: string, answer: string) => unknown)(id, answer)
  })
  if (ctx.state.alibi.status === 'question') ctx.fire('host:alibi-reveal')
}

const game: ManualGame = {
  screens: [
    { id: 'alibi:idle', label: 'The Alibi prêt', when: (s) => s.alibi.status === 'idle', next: (ctx) => ctx.fire('host:test-alibi-start') },
    {
      id: 'alibi:transition',
      label: 'Écran d’attente avant le tour',
      when: (s) => s.alibi.status === 'transition',
      next: (ctx) => (ctx.api.prepareAlibiTurn as (turn: number) => void)(0),
    },
    { id: 'alibi:setup', label: 'Suspects choisis, scénario affiché', when: (s) => s.alibi.status === 'setup', next: (ctx) => ctx.fire('host:alibi-start-prep') },
    { id: 'alibi:prep', label: 'Les suspects préparent leur histoire', when: (s) => s.alibi.status === 'prep', next: (ctx) => ctx.fire('host:alibi-end-prep') },
    {
      id: 'alibi:question',
      label: 'Question posée, les suspects répondent',
      when: (s) => s.alibi.status === 'question',
      next: (ctx) => ctx.fire('host:alibi-reveal'),
      outcomes: [
        { id: 'same', label: 'Les deux donnent la même réponse', apply: (ctx) => suspectsAnswer(ctx, () => 'Au Malibu Club') },
        { id: 'clash', label: 'Les réponses ne collent pas', apply: (ctx) => suspectsAnswer(ctx, (p) => (p === 0 ? 'Au Malibu Club' : 'À la plage')) },
        { id: 'one-missing', label: 'Un seul suspect répond', apply: (ctx) => suspectsAnswer(ctx, (p) => (p === 0 ? 'Au Malibu Club' : null)) },
        { id: 'timeout', label: 'Personne ne répond (temps écoulé)', apply: (ctx) => ctx.fire('host:alibi-reveal') },
      ],
    },
    {
      id: 'alibi:compare',
      label: 'Réponses côte à côte, l’hôte juge',
      when: (s) => s.alibi.status === 'compare',
      next: (ctx) => ctx.fire('host:alibi-match'),
      outcomes: [
        { id: 'match', label: 'Ça colle', apply: (ctx) => ctx.fire('host:alibi-match') },
        { id: 'mismatch', label: 'Ça ne colle pas', apply: (ctx) => ctx.fire('host:alibi-mismatch') },
      ],
    },
    { id: 'alibi:verdict', label: 'Verdict de la question', when: (s) => s.alibi.status === 'verdict', next: (ctx) => ctx.fire('host:alibi-next') },
    { id: 'alibi:summary', label: 'Bilan du tour (l’alibi tient ou tombe)', when: (s) => s.alibi.status === 'summary', next: (ctx) => ctx.fire('host:alibi-next') },
    { id: 'alibi:scoreboard', label: 'Classement The Alibi', when: (s) => s.alibi.status === 'scoreboard', next: (ctx) => ctx.fire('host:alibi-finish') },
  ],
}

export default game
