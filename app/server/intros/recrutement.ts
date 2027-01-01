import type { ChapterIntros } from './types.ts'

export const recrutement: ChapterIntros = {
  chapter: { id: 'recrutement', name: 'Le recrutement', games: ['quiz', 'emoji'] },
  chapterIntro: [{ kind: 'title', title: 'Le recrutement', line: '' }],
  gameIntros: {
    quiz: [
      { kind: 'title', title: 'Vice Quiz', line: '' },
      { kind: 'story', title: 'Le fixer', line: 'Un fixer veut voir qui a du cerveau. Vous n’êtes pas encore des crews.' },
      { kind: 'story', title: 'Le test', line: 'Les meilleurs cerveaux de la salle formeront l’équipe rose.' },
      { kind: 'rule', title: 'Règle', line: 'Un téléphone, une seule réponse par question.', icon: 'smartphone' },
      { kind: 'rule', title: 'Points', line: 'Bonne réponse + vite = plus de points.', icon: 'coins' },
      { kind: 'rule', title: 'Le piège', line: 'Un tap et c’est verrouillé. Pas de retour.', icon: 'lock-keyhole' },
    ],
    emoji: [
      { kind: 'title', title: 'Emoji Gang', line: '' },
      { kind: 'rule', title: 'Règle', line: 'Devine avec les emojis. Buzz, puis réponds à voix haute.', icon: 'bell-ring' },
      { kind: 'rule', title: 'Le piège', line: 'Bonne réponse: points. Mauvaise: tu en perds.', icon: 'x' },
    ],
  },
}
