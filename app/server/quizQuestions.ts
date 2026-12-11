export type QuizQuestion = {
  id: string
  prompt: string
  options: [string, string, string, string]
  correctIndex: number
}

export const quizQuestions: QuizQuestion[] = [
  {
    id: 'gold-symbol',
    prompt: "Quel est le symbole chimique de l'or ?",
    options: ['Au', 'Ag', 'Or', 'Fe'],
    correctIndex: 0,
  },
  {
    id: 'abel-tesfaye',
    prompt: "Quel artiste s'appelle réellement Abel Tesfaye ?",
    options: ['Travis Scott', 'The Weeknd', 'Drake', 'Frank Ocean'],
    correctIndex: 1,
  },
  {
    id: 'sudan-pyramids',
    prompt: "Quel pays abrite plus de pyramides que l'Égypte ?",
    options: ['Mexique', 'Soudan', 'Inde', 'Pérou'],
    correctIndex: 1,
  },
  {
    id: 'smallest-bone',
    prompt: 'Quel est le plus petit os humain ?',
    options: ['Rotule', 'Radius', 'Étrier', 'Coccyx'],
    correctIndex: 2,
  },
  {
    id: 'berlin-wall',
    prompt: 'Quand le mur de Berlin est-il tombé ?',
    options: ['1975', '1991', '1999', '1989'],
    correctIndex: 3,
  },
  {
    id: 'atmosphere-nitrogen',
    prompt: "Quel gaz compose environ 78 % de l'atmosphère ?",
    options: ['Azote', 'Hydrogène', 'Oxygène', 'Hélium'],
    correctIndex: 0,
  },
  {
    id: 'women-vote-new-zealand',
    prompt: 'Quel pays accorda en premier le droit de vote national aux femmes ?',
    options: ['États-Unis', 'Finlande', 'Nouvelle-Zélande', 'France'],
    correctIndex: 2,
  },
  {
    id: 'brazil-capital',
    prompt: 'Quelle est la capitale du Brésil ?',
    options: ['Rio de Janeiro', 'Brasília', 'São Paulo', 'Popozão'],
    correctIndex: 1,
  },
  {
    id: 'odyssey-hero',
    prompt: "Qui est le héros de L'Odyssée ?",
    options: ['Achille', 'Hector', 'Ulysse', 'Héraclès'],
    correctIndex: 2,
  },
  {
    id: 'largest-desert',
    prompt: 'Quel est le plus grand désert du monde ?',
    options: ['Antarctique', 'Sahara', 'Gobi', "Désert d'Arabie"],
    correctIndex: 0,
  },
]
