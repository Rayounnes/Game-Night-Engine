import type { ChapterIntros } from './types.ts'

export const reperage: ChapterIntros = {
  chapter: { id: 'reperage', name: 'Le repérage', games: ['wanted', 'focus', 'price', 'street'] },
  chapterIntro: [{ kind: 'title', title: 'Le repérage', line: '' }],
  gameIntros: {
    wanted: [
      { kind: 'title', title: 'Most Wanted', line: '' },
      { kind: 'story', title: 'La cible', line: 'Le job est à vous. Reste à savoir qui on vise.' },
      { kind: 'story', title: 'La photo', line: 'Le dossier est truqué. Une star se cache sous les retouches.' },
      { kind: 'rule', title: 'Buzzer', line: 'Tu la reconnais ? Buzze et dis son nom à voix haute.', icon: 'bell-ring' },
      { kind: 'rule', title: 'Points', line: 'Juste : ta crew marque. Plus tu buzzes tôt, plus ça paie.', icon: 'coins' },
      { kind: 'rule', title: 'Piège', line: 'Faux nom ? Tu ne rebuzzes plus sur cette photo.', icon: 'x' },
    ],
    focus: [
      { kind: 'title', title: 'Vice Focus', line: '' },
      { kind: 'story', title: 'La planque', line: 'Planque en bas de chez la cible. La caméra est floue.' },
      { kind: 'rule', title: 'Buzzer', line: 'L’image devient nette. Buzze tôt, dis qui c’est.', icon: 'eye' },
      { kind: 'rule', title: 'Piège', line: 'Une seule tentative par image. Buzze tôt, pas au hasard.', icon: 'x' },
    ],
    price: [
      { kind: 'title', title: 'Vice Price', line: '' },
      { kind: 'story', title: 'Le receleur', line: 'Le receleur rachète le butin. Mais il teste votre œil.' },
      { kind: 'rule', title: 'Prix', line: 'Un objet à l’écran. Tape ton prix sur le téléphone.', icon: 'smartphone' },
      { kind: 'rule', title: 'Points', line: 'Le plus proche gagne. Le prix pile paie encore plus.', icon: 'coins' },
      { kind: 'rule', title: 'Piège', line: 'Trop cher = zéro. Reste sous le vrai prix.', icon: 'bomb' },
    ],
    street: [
      { kind: 'title', title: 'Street Scramble', line: '' },
      { kind: 'story', title: 'Le code', line: 'Le code du coffre est brouillé. Remettez les lettres en place.' },
      { kind: 'rule', title: 'Buzzer', line: 'Lettres en vrac. Buzze et dis le mot à voix haute.', icon: 'bell-ring' },
      { kind: 'rule', title: 'Piège', line: 'Faux mot ? Plus de buzzer pour toi sur ce mot.', icon: 'x' },
    ],
    // Not in the current line-up: kept so the key has a default.
    bar: [
      { kind: 'title', title: 'Bar ou pas Bar', line: '' },
      { kind: 'story', title: 'Le mot de passe', line: 'Le contact ne parle qu’en punchlines. À vous de trier.' },
      { kind: 'rule', title: 'Vote', line: 'Une punchline à l’écran. Vote Bar ou Pas Bar.', icon: 'smartphone' },
      { kind: 'rule', title: 'Points', line: 'Bon vote : ta crew marque. Plus tu votes tôt, plus ça paie.', icon: 'coins' },
    ],
  },
}
