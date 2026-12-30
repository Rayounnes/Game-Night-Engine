export type SafeCrackerSafeKind = 'code' | 'word'

export type SafeCrackerSafe = {
  // 'code': four digits. 'word': A-Z capitals, no accents, 4 to 8 letters.
  kind: SafeCrackerSafeKind
  code: string
  clues: string[]
}

export type SafeCrackerRound = {
  id: string
  pink: SafeCrackerSafe
  cyan: SafeCrackerSafe
}

// Every default digit safe has exactly one solution and no redundant clue.
// `npm run verify-safes` checks that by brute force over 0000-9999 (word safes are skipped).
// Both crews of a round share one kind, and word safes share one length.
export const safeCrackerRounds: SafeCrackerRound[] = [
  {
    id: 'safe-1',
    pink: {
      kind: 'code',
      code: '4258',
      clues: [
        'Le premier chiffre est le double du deuxième.',
        'Le troisième chiffre est un 5.',
        'Le dernier chiffre est pair et plus grand que 6.',
        'La somme des quatre chiffres fait 19.',
      ],
    },
    cyan: {
      kind: 'code',
      code: '2614',
      clues: [
        'Le deuxième chiffre est le triple du premier.',
        'Le dernier chiffre est un 4.',
        'Le troisième chiffre est impair et plus petit que 2.',
        'La somme des quatre chiffres fait 13.',
      ],
    },
  },
  {
    id: 'safe-word',
    pink: {
      kind: 'word',
      code: 'TRESOR',
      clues: [
        'Le mot a six lettres et commence par un T.',
        'Les pirates en rêvent la nuit.',
        'Ton ex t’appelait « mon … » avant de te ghoster.',
        'Il finit comme « Thor », le dieu nordique.',
      ],
    },
    cyan: {
      kind: 'word',
      code: 'CASINO',
      clues: [
        'Le mot a six lettres et finit par un O.',
        'Las Vegas en est remplie.',
        'Dans Ocean’s Eleven, on en braque trois d’un coup.',
        'On y entre avec un billet, on en ressort sans rien.',
      ],
    },
  },
  {
    id: 'safe-2',
    pink: {
      kind: 'code',
      code: '5845',
      clues: [
        'Le dernier chiffre est plus petit que 6.',
        'Le premier et le dernier chiffre font 10 à eux deux.',
        'Le deuxième chiffre vaut le premier plus 3.',
        'Le troisième chiffre est la moitié du deuxième.',
      ],
    },
    cyan: {
      kind: 'code',
      code: '2637',
      clues: [
        'Le dernier chiffre est plus grand que 5 et plus petit que 9.',
        'Le premier et le dernier chiffre font 9 à eux deux.',
        'Le deuxième chiffre vaut le premier plus 4.',
        'Le troisième chiffre est la moitié du deuxième.',
      ],
    },
  },
  {
    id: 'safe-3',
    pink: {
      kind: 'code',
      code: '7351',
      clues: [
        'Les quatre chiffres sont tous différents.',
        'Le nombre des deux premiers chiffres et celui des deux derniers font 124 à eux deux.',
        'Le premier et le dernier chiffre font autant que les deux du milieu.',
        'Le nombre des deux premiers chiffres est plus grand que celui des deux derniers.',
      ],
    },
    cyan: {
      kind: 'code',
      code: '4602',
      clues: [
        'Les quatre chiffres sont tous différents.',
        'Le nombre des deux premiers chiffres et celui des deux derniers font 48 à eux deux.',
        'Le premier et le dernier chiffre font autant que les deux du milieu.',
        'Le nombre des deux premiers chiffres est plus grand que celui des deux derniers.',
      ],
    },
  },
]
