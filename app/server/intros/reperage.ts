import type { ChapterIntros } from './types.ts'

export const reperage: ChapterIntros = {
  chapter: { id: 'reperage', name: 'Repérage', games: ['wanted', 'focus', 'price', 'street'] },
  chapterIntro: [
    { title: 'Repérage', line: 'On étudie la cible avant de frapper.', icon: '🔭' },
  ],
  gameIntros: {
    wanted: [{ title: 'Most Wanted', line: 'Retrouve qui se cache derrière l’indice.', icon: '🕵️' }],
    focus: [{ title: 'Focus', line: 'Regarde bien. Tout se joue sur un détail.', icon: '🔍' }],
    price: [{ title: 'Vice Price', line: 'Devine le prix. Le plus proche gagne.', icon: '💸' }],
    street: [{ title: 'Street Scramble', line: 'Remets les lettres dans l’ordre.', icon: '🔤' }],
    // Not in the current line-up: kept so the key has a default.
    bar: [{ title: 'Bar ou pas bar', line: 'Un lieu, deux choix. Fais le bon.', icon: '🍸' }],
    emoji: [{ title: 'Emoji Gang', line: 'Devine avec des emojis.', icon: '😎' }],
  },
}
