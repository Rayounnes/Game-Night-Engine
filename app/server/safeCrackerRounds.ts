export type SafeCrackerSafe = {
  code: string
  clues: string[]
}

export type SafeCrackerRound = {
  id: string
  pink: SafeCrackerSafe
  cyan: SafeCrackerSafe
}

// Every default safe has exactly one solution and no redundant clue.
// `npm run verify-safes` checks that by brute force over 0000-9999.
export const safeCrackerRounds: SafeCrackerRound[] = [
  {
    id: 'safe-1',
    pink: {
      code: '4258',
      clues: [
        'Le premier chiffre est le double du deuxième.',
        'Le troisième chiffre est un 5.',
        'Le dernier chiffre est pair et plus grand que 6.',
        'La somme des quatre chiffres fait 19.',
      ],
    },
    cyan: {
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
    id: 'safe-2',
    pink: {
      code: '5845',
      clues: [
        'Le dernier chiffre est plus petit que 6.',
        'Le premier et le dernier chiffre font 10 à eux deux.',
        'Le deuxième chiffre vaut le premier plus 3.',
        'Le troisième chiffre est la moitié du deuxième.',
      ],
    },
    cyan: {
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
      code: '7351',
      clues: [
        'Les quatre chiffres sont tous différents.',
        'Le nombre des deux premiers chiffres et celui des deux derniers font 124 à eux deux.',
        'Le premier et le dernier chiffre font autant que les deux du milieu.',
        'Le nombre des deux premiers chiffres est plus grand que celui des deux derniers.',
      ],
    },
    cyan: {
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
