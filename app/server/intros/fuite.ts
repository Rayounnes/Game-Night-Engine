import type { ChapterIntros } from './types.ts'

export const fuite: ChapterIntros = {
  chapter: { id: 'fuite', name: 'La fuite', games: ['dye', 'fm', 'switch'] },
  chapterIntro: [
    { title: 'La fuite', line: 'Le butin est sorti. Il faut disparaître.', icon: '🚗' },
  ],
  gameIntros: {
    dye: [{ title: 'Dye Pack', line: 'Le sac va exploser. Passe-le à temps.', icon: '💥' }],
    fm: [{ title: 'Vice FM', line: 'Reconnais le morceau avant les autres.', icon: '📻' }],
    switch: [{ title: 'The Switch', line: 'Partage ou trahis. Tu choisis.', icon: '🔀' }],
  },
}
