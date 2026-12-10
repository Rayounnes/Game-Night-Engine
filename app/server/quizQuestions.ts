export type QuizQuestion = {
  id: string
  prompt: string
  options: [string, string, string, string]
  correctIndex: number
}

export const quizQuestions: QuizQuestion[] = [
  {
    id: 'water-formula',
    prompt: "Quelle est la formule chimique de l'eau ?",
    options: ['H₂O', 'CO₂', 'O₂', 'NaCl'],
    correctIndex: 0,
  },
  {
    id: 'relativity',
    prompt: 'Qui a proposé la théorie de la relativité ?',
    options: ['Isaac Newton', 'Albert Einstein', 'Marie Curie', 'Nikola Tesla'],
    correctIndex: 1,
  },
  {
    id: 'photosynthesis',
    prompt: "Quel élément fournit l'énergie utilisée par la photosynthèse ?",
    options: ['Le vent', 'La lumière', 'Le sel', 'La gravité'],
    correctIndex: 1,
  },
  {
    id: 'hexagon',
    prompt: 'Combien de côtés possède un hexagone ?',
    options: ['5', '6', '7', '8'],
    correctIndex: 1,
  },
  {
    id: 'square-root',
    prompt: 'Quelle est la racine carrée de 121 ?',
    options: ['9', '10', '11', '12'],
    correctIndex: 2,
  },
  {
    id: 'mona-lisa',
    prompt: 'Qui a peint La Joconde ?',
    options: ['Pablo Picasso', 'Claude Monet', 'Vincent van Gogh', 'Léonard de Vinci'],
    correctIndex: 3,
  },
  {
    id: 'star-wars',
    prompt: 'Dans quelle saga entend-on « Je suis ton père » ?',
    options: ['Star Wars', 'Harry Potter', 'Matrix', 'Le Seigneur des anneaux'],
    correctIndex: 0,
  },
  {
    id: 'spider-man',
    prompt: 'Quel super-héros se nomme Peter Parker ?',
    options: ['Batman', 'Spider-Man', 'Superman', 'Iron Man'],
    correctIndex: 1,
  },
  {
    id: 'odyssey',
    prompt: "Qui est le héros de L'Odyssée ?",
    options: ['Achille', 'Hector', 'Ulysse', 'Héraclès'],
    correctIndex: 2,
  },
  {
    id: 'rome',
    prompt: 'Qui fut le premier empereur romain ?',
    options: ['Auguste', 'Jules César', 'Néron', 'Caligula'],
    correctIndex: 0,
  },
  {
    id: 'australia',
    prompt: "Quelle est la capitale de l'Australie ?",
    options: ['Sydney', 'Melbourne', 'Perth', 'Canberra'],
    correctIndex: 3,
  },
  {
    id: 'world-war-one',
    prompt: 'Quand la Première Guerre mondiale a-t-elle eu lieu ?',
    options: ['1905–1909', '1914–1918', '1939–1945', '1947–1951'],
    correctIndex: 1,
  },
]
