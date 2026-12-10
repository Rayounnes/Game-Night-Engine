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
  places: undefined,
  people: undefined,
  songs: undefined,
  memes: undefined,
}
