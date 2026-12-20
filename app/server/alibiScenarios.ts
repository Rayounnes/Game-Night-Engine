export type AlibiScenario = {
  id: string
  prompt: string
  questions: string[]
}

export const alibiScenarios: AlibiScenario[] = [
  {
    id: 'alibi-1',
    prompt: 'Hier soir, vous étiez ensemble au restaurant.',
    questions: ['Quel type de cuisine ?', 'Qui a payé l’addition ?', 'Comment êtes-vous rentrés ?', 'Qu’avez-vous bu ?'],
  },
  {
    id: 'alibi-2',
    prompt: 'Samedi, vous étiez au même mariage.',
    questions: ['Qui se mariait ?', 'De quelle couleur était la tenue de l’autre ?', 'Qui a quitté la piste en dernier ?', 'Quel était le dessert ?'],
  },
  {
    id: 'alibi-3',
    prompt: 'Vous avez passé le week-end ensemble à Marrakech.',
    questions: ['Dans quel quartier dormiez-vous ?', 'Qui a perdu quelque chose ?', 'Quel était le plat du premier soir ?', 'Qui a négocié au souk ?'],
  },
  {
    id: 'alibi-4',
    prompt: 'Vous étiez en boîte jusqu’à cinq heures.',
    questions: ['Comment s’appelait la boîte ?', 'Combien a coûté la bouteille ?', 'Qui a récupéré un numéro ?', 'Quelle chanson vous a fait hurler ?'],
  },
]
