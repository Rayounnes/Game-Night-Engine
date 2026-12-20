export type StreetScrambleRoundDefinition = {
  id: string
  publicId: string
  scrambled: string
  answer: string
  // Old saved configs may still carry an accepted-answers list. It is no longer used.
  acceptedAnswers?: string[]
}

export const streetScrambleRounds: StreetScrambleRoundDefinition[] = [
  {
    id: 'flamant',
    publicId: 'street-01',
    scrambled: 'MALFANT',
    answer: 'Flamant',
  },
  {
    id: 'palmier',
    publicId: 'street-02',
    scrambled: 'MELPIRA',
    answer: 'Palmier',
  },
  {
    id: 'casino',
    publicId: 'street-03',
    scrambled: 'SOINAC',
    answer: 'Casino',
  },
  {
    id: 'limousine',
    publicId: 'street-04',
    scrambled: 'MUSILIONE',
    answer: 'Limousine',
  },
  {
    id: 'cocktail',
    publicId: 'street-05',
    scrambled: 'TACLOCKI',
    answer: 'Cocktail',
  },
  {
    id: 'plage',
    publicId: 'street-06',
    scrambled: 'GELAP',
    answer: 'Plage',
  },
  {
    id: 'diamant',
    publicId: 'street-07',
    scrambled: 'MANITAD',
    answer: 'Diamant',
  },
  {
    id: 'radio',
    publicId: 'street-08',
    scrambled: 'DORIA',
    answer: 'Radio',
  },
  {
    id: 'bateau',
    publicId: 'street-09',
    scrambled: 'TAUBEA',
    answer: 'Bateau',
  },
  {
    id: 'neon',
    publicId: 'street-10',
    scrambled: 'ONÉN',
    answer: 'Néon',
  },
]
