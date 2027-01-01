import type { ChapterIntros } from './types.ts'

export const fuite: ChapterIntros = {
  chapter: { id: 'fuite', name: 'La fuite', games: ['dye', 'fm', 'switch'] },
  chapterIntro: [{ kind: 'title', title: 'La fuite', line: '' }],
  gameIntros: {
    dye: [
      { kind: 'title', title: 'Dye Pack', line: '' },
      { kind: 'story', title: 'Le sac piégé', line: 'Le cash est dehors. Un sac est piégé à l’encre. Il va péter. Personne ne sait quand.' },
      { kind: 'rule', title: 'À toi', line: '« À TOI » sur ton tél ? Une réponse au thème, avant le boom.', icon: 'bomb' },
      { kind: 'rule', title: 'Passe', line: 'Réponse validée : le sac file en face. Chrono caché.', icon: 'arrow-left-right' },
      { kind: 'rule', title: 'Boom', line: 'Le sac pète dans tes mains ? Ton crew paie.', icon: 'droplets' },
    ],
    fm: [
      { kind: 'title', title: 'Vice FM', line: '' },
      { kind: 'story', title: 'La radio', line: 'Pied au plancher. Dans la caisse, 173.8 - CocoDIO FM passe des sons tordus.' },
      { kind: 'rule', title: 'Buzz', line: 'Tu reconnais ? Buzze sur ton tél. Dis titre ou artiste.', icon: 'radio' },
      { kind: 'rule', title: 'Vitesse', line: 'Bonne réponse : ton crew encaisse. Plus vite, plus gros.', icon: 'coins' },
      { kind: 'rule', title: 'Piège', line: 'Faux ? Plus de buzz pour toi sur ce son.', icon: 'x' },
    ],
    switch: [
      { kind: 'title', title: 'The Switch', line: '' },
      { kind: 'story', title: 'Le partage', line: 'Dernier arrêt. Deux sacs sur la table. Un plein, un vide. Qui repart riche ?' },
      { kind: 'rule', title: 'Le duel', line: 'Une personne par crew. Une seule voit son sac.', icon: 'eye' },
      { kind: 'rule', title: 'Le bluff', line: 'Bluff, puis l’autre tape GARDER ou ÉCHANGER.', icon: 'arrow-left-right' },
      { kind: 'rule', title: 'Le cash', line: 'Sac plein à la fin : ton crew encaisse. Méfie-toi.', icon: 'coins' },
    ],
  },
}
