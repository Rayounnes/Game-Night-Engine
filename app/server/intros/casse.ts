import type { ChapterIntros } from './types.ts'

export const casse: ChapterIntros = {
  chapter: { id: 'casse', name: 'Le casse', games: ['alibi', 'safe', 'buyin', 'heist'] },
  chapterIntro: [{ kind: 'title', title: 'Le casse', line: '' }],
  gameIntros: {
    alibi: [
      { kind: 'title', title: 'Alibi', line: '' },
      { kind: 'story', title: 'L’interrogatoire', line: 'La police pose des questions.' },
      { kind: 'rule', title: 'Règle', line: 'L’histoire doit tenir.', icon: 'fingerprint' },
    ],
    safe: [
      { kind: 'title', title: 'Safe Cracker', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Trouve le code avant l’autre équipe.', icon: 'lock-keyhole' },
    ],
    buyin: [
      { kind: 'title', title: 'The Buy-In', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Mise sur une équipe.', icon: 'coins' },
    ],
    heist: [
      { kind: 'title', title: 'Mot de passe', line: '' },
      { kind: 'story', title: 'La porte', line: 'Il faut le mot de passe.' },
      { kind: 'rule', title: 'Règle', line: 'Fais deviner le mot sans le dire.', icon: 'key-round' },
    ],
  },
}
