import type { ChapterIntros } from './types.ts'

export const recrutement: ChapterIntros = {
  chapter: { id: 'recrutement', name: 'Recrutement', games: ['quiz', 'emoji'] },
  chapterIntro: [{ kind: 'title', title: 'Recrutement', line: '' }],
  gameIntros: {
    quiz: [
      { kind: 'title', title: 'Vice Quiz', line: '' },
      { kind: 'story', title: 'Le recrutement', line: 'Le boss cherche deux équipes.' },
      { kind: 'rule', title: 'Règle', line: 'Réponds vite sur ton téléphone.', icon: 'smartphone' },
    ],
    emoji: [
      { kind: 'title', title: 'Emoji Gang', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Devine le film avec des emojis.', icon: 'bell-ring' },
    ],
  },
}
