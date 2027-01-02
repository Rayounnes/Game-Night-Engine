import type { ChapterIntros } from './types.ts'

export const casse: ChapterIntros = {
  chapter: { id: 'casse', name: 'Le casse', games: ['alibi', 'safe', 'buyin', 'heist'] },
  chapterIntro: [{ kind: 'title', title: 'Le casse', line: '' }],
  gameIntros: {
    alibi: [
      { kind: 'title', title: 'The Alibi', line: '' },
      { kind: 'story', title: 'Cover Story', line: 'Nuit du casse. Les flics vous cuisinent avant le départ.' },
      { kind: 'story', title: 'La taupe', line: 'Gardez la même version. Et gare à la taupe dans vos rangs.' },
      { kind: 'rule', title: 'Les suspects', line: 'Deux membres d’un crew ont 45 s pour caler leur histoire.', icon: 'fingerprint' },
      { kind: 'rule', title: 'Les réponses', line: 'Puis on répond sans se parler. Mêmes réponses : +$15K.', icon: 'smartphone' },
      { kind: 'rule', title: 'Le pari', line: 'Les autres parient sur leur tél : ça tient ou ça tombe ?', icon: 'coins' },
    ],
    safe: [
      { kind: 'title', title: 'Safe Cracker', line: '' },
      { kind: 'story', title: 'Vault Door', line: 'Devant le coffre. Quatre chiffres vous séparent du butin.' },
      { kind: 'rule', title: 'Les indices', line: 'Chaque tél reçoit un indice secret. Dites-les fort.', icon: 'eye' },
      { kind: 'rule', title: 'Le code', line: 'Tapez le code à 4 chiffres. Faux code : clavier bloqué 5 s.', icon: 'lock-keyhole' },
      { kind: 'rule', title: 'Les gains', line: '1er coffre ouvert : $30K. Le 2e : $15K. Vous avez 90 s.', icon: 'vault' },
    ],
    buyin: [
      { kind: 'title', title: 'The Buy-In', line: '' },
      { kind: 'story', title: 'The Bet', line: 'Avant le coffre, chaque crew mise sur sa victoire.' },
      { kind: 'rule', title: 'La mise', line: 'Un tél par crew, tiré au sort, mise en secret. 30 s.', icon: 'smartphone' },
      { kind: 'rule', title: 'Le plafond', line: 'Jusqu’à $100K, par paliers de $25K. Pas de mise : 0.', icon: 'coins' },
      { kind: 'rule', title: 'Le verdict', line: 'Meilleur crew au Heist : gagne sa mise. L’autre la perd.', icon: 'trophy' },
    ],
    heist: [
      { kind: 'title', title: 'The Heist', line: '' },
      { kind: 'story', title: 'Vault Breach', line: 'Vous êtes dans le coffre. Le butin sort mot par mot.' },
      { kind: 'rule', title: 'Le guide', line: 'Un tél voit le mot. Indice d’un mot, son crew devine.', icon: 'key-round' },
      { kind: 'rule', title: 'Le prix', line: 'Trouvé au 1er indice : $10K. Chaque indice en plus : moins de cash.', icon: 'arrow-left-right' },
      { kind: 'rule', title: 'Le piège', line: 'Indice de deux mots, ou le mot lui-même : mot perdu.', icon: 'x' },
    ],
  },
}
