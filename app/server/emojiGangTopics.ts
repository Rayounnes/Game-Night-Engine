import type { EmojiGangIconId, EmojiGangTopicId } from '../src/types.ts'

export type EmojiGangClue = {
  id: string
  publicId: string
  icons: EmojiGangIconId[]
  answer: string
  acceptedAnswers: string[]
}

export type EmojiGangTopic = {
  id: EmojiGangTopicId
  label: string
  requiresSegment: 'teams' | 'street-scramble' | 'vice-price' | 'most-wanted' | 'the-heist'
  itemLabel: string
  itemsLabel: string
  prompt: string
  placeholder: string
  instruction: string
  tvPrompt: string
  nextGame: string
  clues: EmojiGangClue[]
}

export const emojiGangTopics: Record<EmojiGangTopicId, EmojiGangTopic | undefined> = {
  films: {
    id: 'films',
    label: 'Films',
    requiresSegment: 'teams',
    itemLabel: 'Film',
    itemsLabel: 'films',
    prompt: 'Quel est ce film ?',
    placeholder: 'Titre du film',
    instruction: 'Deux films. Vingt secondes. Tape le titre.',
    tvPrompt: 'Tape le titre sur ton téléphone.',
    nextGame: 'Street Scramble',
    clues: [
      {
        id: 'titanic',
        publicId: 'clue-01',
        icons: ['ship', 'snowflake', 'heart'],
        answer: 'Titanic',
        acceptedAnswers: ['titanic', 'le titanic'],
      },
      {
        id: 'harry-potter',
        publicId: 'clue-02',
        icons: ['glasses', 'zap', 'castle'],
        answer: 'Harry Potter',
        acceptedAnswers: [
          'harry potter',
          'harrypotter',
          "harry potter à l'école des sorciers",
          'harry potter et la pierre philosophale',
        ],
      },
    ],
  },
  places: {
    id: 'places',
    label: 'Lieux',
    requiresSegment: 'street-scramble',
    itemLabel: 'Lieu',
    itemsLabel: 'lieux',
    prompt: 'Quel est ce lieu ?',
    placeholder: 'Nom du lieu',
    instruction: 'Deux lieux. Vingt secondes. Tape le nom.',
    tvPrompt: 'Tape le lieu sur ton téléphone.',
    nextGame: 'Vice Price',
    clues: [
      {
        id: 'paris',
        publicId: 'clue-01',
        icons: ['croissant', 'landmark', 'heart'],
        answer: 'Paris',
        acceptedAnswers: ['paris', 'ville de paris'],
      },
      {
        id: 'miami',
        publicId: 'clue-02',
        icons: ['tree-palm', 'waves', 'sun'],
        answer: 'Miami',
        acceptedAnswers: ['miami', 'miami beach'],
      },
    ],
  },
  people: {
    id: 'people',
    label: 'Personnes célèbres',
    requiresSegment: 'vice-price',
    itemLabel: 'Personne',
    itemsLabel: 'personnes',
    prompt: 'Qui est cette personne ?',
    placeholder: 'Nom de la personne',
    instruction: 'Deux personnes. Vingt secondes. Tape le nom.',
    tvPrompt: 'Tape le nom sur ton téléphone.',
    nextGame: 'Most Wanted',
    clues: [
      {
        id: 'albert-einstein',
        publicId: 'clue-01',
        icons: ['brain', 'atom', 'lightbulb'],
        answer: 'Albert Einstein',
        acceptedAnswers: ['albert einstein', 'einstein'],
      },
      {
        id: 'michael-jackson',
        publicId: 'clue-02',
        icons: ['music', 'moon', 'footprints'],
        answer: 'Michael Jackson',
        acceptedAnswers: ['michael jackson', 'mike jackson', 'mj'],
      },
    ],
  },
  songs: {
    id: 'songs',
    label: 'Chansons',
    requiresSegment: 'most-wanted',
    itemLabel: 'Chanson',
    itemsLabel: 'chansons',
    prompt: 'Quelle est cette chanson ?',
    placeholder: 'Titre de la chanson',
    instruction: 'Deux chansons. Vingt secondes. Tape le titre.',
    tvPrompt: 'Tape le titre sur ton téléphone.',
    nextGame: 'The Heist',
    clues: [
      {
        id: 'blinding-lights',
        publicId: 'clue-01',
        icons: ['eye-off', 'lightbulb', 'car-front'],
        answer: 'Blinding Lights',
        acceptedAnswers: ['blinding lights', 'blinding light'],
      },
      {
        id: 'umbrella',
        publicId: 'clue-02',
        icons: ['umbrella', 'cloud-rain', 'music'],
        answer: 'Umbrella',
        acceptedAnswers: ['umbrella', 'under my umbrella'],
      },
    ],
  },
  memes: {
    id: 'memes',
    label: 'Mèmes',
    requiresSegment: 'the-heist',
    itemLabel: 'Mème',
    itemsLabel: 'mèmes',
    prompt: 'Quel est ce mème ?',
    placeholder: 'Nom du mème',
    instruction: 'Deux mèmes. Vingt secondes. Tape le nom.',
    tvPrompt: 'Tape le nom du mème sur ton téléphone.',
    nextGame: 'Vice FM',
    clues: [
      {
        id: 'this-is-fine',
        publicId: 'clue-01',
        icons: ['coffee', 'dog', 'flame'],
        answer: 'This Is Fine',
        acceptedAnswers: ['this is fine', 'thisisfine', 'tout va bien'],
      },
      {
        id: 'distracted-boyfriend',
        publicId: 'clue-02',
        icons: ['users', 'eye', 'heart'],
        answer: 'Distracted Boyfriend',
        acceptedAnswers: [
          'distracted boyfriend',
          'boyfriend distrait',
          'mec distrait',
          'copain distrait',
        ],
      },
    ],
  },
}
