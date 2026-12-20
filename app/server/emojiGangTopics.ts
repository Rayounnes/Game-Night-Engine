import type { EmojiGangTopicId } from '../src/types.ts'

export type EmojiGangClue = {
  id: string
  publicId: string
  emojis: string
  answer: string
  acceptedAnswers: string[]
}

export type EmojiGangTopic = {
  id: EmojiGangTopicId
  label: string
  // Heist beat shown above the topic title. Empty hides it.
  beat: string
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
    beat: 'Intel Drop · Codenames',
    requiresSegment: 'teams',
    itemLabel: 'Film',
    itemsLabel: 'films',
    prompt: 'Quel est ce film ?',
    placeholder: 'Titre du film',
    instruction: 'Deux films. Buzze, puis réponds à voix haute.',
    tvPrompt: 'Buzze sur ton téléphone.',
    nextGame: 'Street Scramble',
    clues: [
      {
        id: 'titanic',
        publicId: 'clue-01',
        emojis: '🚢 ❄️ ❤️',
        answer: 'Titanic',
        acceptedAnswers: ['titanic', 'le titanic'],
      },
      {
        id: 'harry-potter',
        publicId: 'clue-02',
        emojis: '👓 ⚡ 🏰',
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
    beat: 'Intel Drop · Locations',
    requiresSegment: 'street-scramble',
    itemLabel: 'Lieu',
    itemsLabel: 'lieux',
    prompt: 'Quel est ce lieu ?',
    placeholder: 'Nom du lieu',
    instruction: 'Deux lieux. Buzze, puis réponds à voix haute.',
    tvPrompt: 'Buzze sur ton téléphone.',
    nextGame: 'Vice Price',
    clues: [
      {
        id: 'paris',
        publicId: 'clue-01',
        emojis: '🥐 🗼 ❤️',
        answer: 'Paris',
        acceptedAnswers: ['paris', 'ville de paris'],
      },
      {
        id: 'miami',
        publicId: 'clue-02',
        emojis: '🌴 🌊 ☀️',
        answer: 'Miami',
        acceptedAnswers: ['miami', 'miami beach'],
      },
    ],
  },
  people: {
    id: 'people',
    label: 'Personnes célèbres',
    beat: 'Intel Drop · Persons',
    requiresSegment: 'vice-price',
    itemLabel: 'Personne',
    itemsLabel: 'personnes',
    prompt: 'Qui est cette personne ?',
    placeholder: 'Nom de la personne',
    instruction: 'Deux personnes. Buzze, puis réponds à voix haute.',
    tvPrompt: 'Buzze sur ton téléphone.',
    nextGame: 'Most Wanted',
    clues: [
      {
        id: 'albert-einstein',
        publicId: 'clue-01',
        emojis: '🧠 ⚛️ 💡',
        answer: 'Albert Einstein',
        acceptedAnswers: ['albert einstein', 'einstein'],
      },
      {
        id: 'michael-jackson',
        publicId: 'clue-02',
        emojis: '🎵 🌙 👣',
        answer: 'Michael Jackson',
        acceptedAnswers: ['michael jackson', 'mike jackson', 'mj'],
      },
    ],
  },
  songs: {
    id: 'songs',
    label: 'Chansons',
    beat: 'Intel Drop · Frequencies',
    requiresSegment: 'most-wanted',
    itemLabel: 'Chanson',
    itemsLabel: 'chansons',
    prompt: 'Quelle est cette chanson ?',
    placeholder: 'Titre de la chanson',
    instruction: 'Deux chansons. Buzze, puis réponds à voix haute.',
    tvPrompt: 'Buzze sur ton téléphone.',
    nextGame: 'The Heist',
    clues: [
      {
        id: 'blinding-lights',
        publicId: 'clue-01',
        emojis: '🙈 💡 🚗',
        answer: 'Blinding Lights',
        acceptedAnswers: ['blinding lights', 'blinding light'],
      },
      {
        id: 'umbrella',
        publicId: 'clue-02',
        emojis: '☂️ 🌧️ 🎵',
        answer: 'Umbrella',
        acceptedAnswers: ['umbrella', 'under my umbrella'],
      },
    ],
  },
  memes: {
    id: 'memes',
    label: 'Mèmes',
    beat: 'Intel Drop · Memes',
    requiresSegment: 'the-heist',
    itemLabel: 'Mème',
    itemsLabel: 'mèmes',
    prompt: 'Quel est ce mème ?',
    placeholder: 'Nom du mème',
    instruction: 'Deux mèmes. Buzze, puis réponds à voix haute.',
    tvPrompt: 'Buzze sur ton téléphone.',
    nextGame: 'Vice FM',
    clues: [
      {
        id: 'this-is-fine',
        publicId: 'clue-01',
        emojis: '☕ 🐶 🔥',
        answer: 'This Is Fine',
        acceptedAnswers: ['this is fine', 'thisisfine', 'tout va bien'],
      },
      {
        id: 'distracted-boyfriend',
        publicId: 'clue-02',
        emojis: '👫 👀 ❤️',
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
