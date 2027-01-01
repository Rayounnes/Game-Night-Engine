import type { ChapterIntros } from './types.ts'

export const fuite: ChapterIntros = {
  chapter: { id: 'fuite', name: 'La fuite', games: ['dye', 'fm', 'switch'] },
  chapterIntro: [{ kind: 'title', title: 'La fuite', line: '' }],
  gameIntros: {
    dye: [
      { kind: 'title', title: 'Dye Pack', line: '' },
      { kind: 'story', title: 'Le sac piégé', line: 'Un sac de cash piégé à l’encre. Il va péter, mais quand ?' },
      { kind: 'rule', title: 'À toi', line: '« À TOI » sur ton tél ? Une réponse au thème, avant le boom.', icon: 'bomb' },
      { kind: 'rule', title: 'Passe', line: 'Réponse validée : le sac file en face. Chrono caché.', icon: 'arrow-left-right' },
      { kind: 'rule', title: 'Boom', line: 'Le sac pète dans tes mains ? Ton crew paie.', icon: 'droplets' },
    ],
    fm: [
      { kind: 'title', title: 'Vice FM', line: '' },
      { kind: 'story', title: 'La radio', line: 'Pied au plancher, CocoDIO FM à fond.' },
      { kind: 'rule', title: 'Buzz', line: 'Tu reconnais ? Buzze sur ton tél. Dis titre ou artiste.', icon: 'radio' },
      { kind: 'rule', title: 'Vitesse', line: 'Bonne réponse : ton crew encaisse. Plus vite, plus gros.', icon: 'coins' },
      { kind: 'rule', title: 'Piège', line: 'Erreur ? Plus de buzz pour toi sur ce son.', icon: 'x' },
    ],
    switch: [
      { kind: 'title', title: 'The Switch', line: '' },
      { kind: 'story', title: 'Le partage', line: 'Deux sacs : un plein, un vide. Qui repart riche ?' },
      { kind: 'rule', title: 'Le duel', line: 'Une personne par crew. Un seul tél montre son sac.', icon: 'eye' },
      { kind: 'rule', title: 'Le bluff', line: 'Bluff, puis l’autre tape GARDER ou ÉCHANGER.', icon: 'arrow-left-right' },
      { kind: 'rule', title: 'Le cash', line: 'Sac plein à la fin : ton crew encaisse. Méfie-toi.', icon: 'coins' },
    ],
  },
}
