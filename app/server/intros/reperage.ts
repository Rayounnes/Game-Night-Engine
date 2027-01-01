import type { ChapterIntros } from './types.ts'

export const reperage: ChapterIntros = {
  chapter: { id: 'reperage', name: 'Repérage', games: ['wanted', 'focus', 'price', 'street'] },
  chapterIntro: [{ kind: 'title', title: 'Repérage', line: '' }],
  gameIntros: {
    wanted: [
      { kind: 'title', title: 'Most Wanted', line: '' },
      { kind: 'story', title: 'La cible', line: 'Il manque une cible.' },
      { kind: 'rule', title: 'Règle', line: 'Trouve qui se cache sur la photo.', icon: 'scan-search' },
    ],
    focus: [
      { kind: 'title', title: 'Focus', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Tout se joue sur un détail.', icon: 'eye' },
    ],
    price: [
      { kind: 'title', title: 'Vice Price', line: '' },
      { kind: 'story', title: 'Le butin', line: 'Combien vaut le butin ?' },
      { kind: 'rule', title: 'Règle', line: 'Le prix le plus proche gagne.', icon: 'coins' },
    ],
    street: [
      { kind: 'title', title: 'Street Scramble', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Remets les lettres dans l’ordre.', icon: 'bell-ring' },
    ],
    // Not in the current line-up: kept so the key has a default.
    bar: [
      { kind: 'title', title: 'Bar ou pas bar', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Un lieu, deux choix.', icon: 'check' },
    ],
  },
}
