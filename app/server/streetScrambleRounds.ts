export type StreetScrambleRoundDefinition = {
  id: string
  publicId: string
  scrambled: string
  answer: string
  acceptedAnswers: string[]
}

export const streetScrambleRounds: StreetScrambleRoundDefinition[] = [
  {
    id: 'flamant',
    publicId: 'street-01',
    scrambled: 'MALFANT',
    answer: 'Flamant',
    acceptedAnswers: ['flamant'],
  },
  {
    id: 'palmier',
    publicId: 'street-02',
    scrambled: 'MELPIRA',
    answer: 'Palmier',
    acceptedAnswers: ['palmier'],
  },
  {
    id: 'casino',
    publicId: 'street-03',
    scrambled: 'SOINAC',
    answer: 'Casino',
    acceptedAnswers: ['casino'],
  },
  {
    id: 'limousine',
    publicId: 'street-04',
    scrambled: 'MUSILIONE',
    answer: 'Limousine',
    acceptedAnswers: ['limousine'],
  },
  {
    id: 'cocktail',
    publicId: 'street-05',
    scrambled: 'TACLOCKI',
    answer: 'Cocktail',
    acceptedAnswers: ['cocktail'],
  },
  {
    id: 'plage',
    publicId: 'street-06',
    scrambled: 'GELAP',
    answer: 'Plage',
    acceptedAnswers: ['plage'],
  },
  {
    id: 'diamant',
    publicId: 'street-07',
    scrambled: 'MANITAD',
    answer: 'Diamant',
    acceptedAnswers: ['diamant'],
  },
  {
    id: 'radio',
    publicId: 'street-08',
    scrambled: 'DORIA',
    answer: 'Radio',
    acceptedAnswers: ['radio'],
  },
  {
    id: 'bateau',
    publicId: 'street-09',
    scrambled: 'TAUBEA',
    answer: 'Bateau',
    acceptedAnswers: ['bateau'],
  },
  {
    id: 'neon',
    publicId: 'street-10',
    scrambled: 'ONÉN',
    answer: 'Néon',
    acceptedAnswers: ['néon', 'neon'],
  },
]
