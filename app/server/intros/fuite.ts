import type { ChapterIntros } from './types.ts'

export const fuite: ChapterIntros = {
  chapter: { id: 'fuite', name: 'La fuite', games: ['dye', 'fm', 'switch'] },
  chapterIntro: [{ kind: 'title', title: 'La fuite', line: '' }],
  gameIntros: {
    dye: [
      { kind: 'title', title: 'Dye Pack', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Le sac va exploser. Passe-le à temps.', icon: 'bomb' },
    ],
    fm: [
      { kind: 'title', title: 'Vice FM', line: '' },
      { kind: 'story', title: 'La radio', line: 'La radio passe en boucle.' },
      { kind: 'rule', title: 'Règle', line: 'Reconnais le morceau avant les autres.', icon: 'radio' },
    ],
    switch: [
      { kind: 'title', title: 'The Switch', line: '' },
      { kind: 'story', title: 'Le partage', line: 'Le butin est sur la table.' },
      { kind: 'rule', title: 'Règle', line: 'Partage ou trahis.', icon: 'arrow-left-right' },
    ],
  },
}
