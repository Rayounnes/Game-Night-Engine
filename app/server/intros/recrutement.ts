import type { ChapterIntros } from './types.ts'

export const recrutement: ChapterIntros = {
  chapter: { id: 'recrutement', name: 'Recrutement', games: ['quiz'] },
  chapterIntro: [
    { title: 'Recrutement', line: 'Deux équipes. Un seul coup.', icon: '🎯' },
  ],
  gameIntros: {
    quiz: [
      { title: 'Vice Quiz', line: 'Réponds vite. Les meilleurs forment les équipes.', icon: '🧠' },
    ],
  },
}
