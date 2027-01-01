import type { ChapterIntros } from './types.ts'

export const casse: ChapterIntros = {
  chapter: { id: 'casse', name: 'Le casse', games: ['alibi', 'safe', 'buyin', 'heist'] },
  chapterIntro: [
    { title: 'Le casse', line: 'Le plan est prêt. C’est maintenant.', icon: '💼' },
  ],
  gameIntros: {
    alibi: [{ title: 'Alibi', line: 'Ton histoire doit tenir face aux questions.', icon: '🕶️' }],
    safe: [{ title: 'Safe Cracker', line: 'Trouve le code avant les autres.', icon: '🔐' }],
    buyin: [{ title: 'The Buy-In', line: 'Mise sur ton équipe. Ou contre.', icon: '🎰' }],
    heist: [{ title: 'Mot de passe', line: 'Fais deviner le mot sans le dire.', icon: '🗝️' }],
  },
}
