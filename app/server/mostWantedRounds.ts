export type MostWantedRoundDefinition = {
  id: string
  publicId: string
  alteredImage: string
  originalImage: string
  answer: string
  // Optional: players buzz and the host rules by hand. Kept so older shows load unchanged.
  acceptedAnswers?: string[]
}

export const mostWantedRounds: MostWantedRoundDefinition[] = [
  {
    id: 'beyonce',
    publicId: 'suspect-01',
    alteredImage: '/most-wanted/1-altered.jpg',
    originalImage: '/most-wanted/1-original.jpg',
    answer: 'Beyoncé',
    acceptedAnswers: ['beyonce', 'beyoncé', 'beyonce knowles', 'beyoncé knowles'],
  },
  {
    id: 'volodymyr-zelensky',
    publicId: 'suspect-02',
    alteredImage: '/most-wanted/2-altered.jpg',
    originalImage: '/most-wanted/2-original.jpg',
    answer: 'Volodymyr Zelensky',
    acceptedAnswers: ['volodymyr zelensky', 'volodymyr zelenskyy', 'zelensky', 'zelenskyy'],
  },
  {
    id: 'elon-musk',
    publicId: 'suspect-03',
    alteredImage: '/most-wanted/3-altered.jpg',
    originalImage: '/most-wanted/3-original.jpg',
    answer: 'Elon Musk',
    acceptedAnswers: ['elon musk', 'musk'],
  },
  {
    id: 'kylian-mbappe',
    publicId: 'suspect-04',
    alteredImage: '/most-wanted/4-altered.jpg',
    originalImage: '/most-wanted/4-original.jpg',
    answer: 'Kylian Mbappé',
    acceptedAnswers: ['kylian mbappe', 'kylian mbappé', 'mbappe', 'mbappé'],
  },
  {
    id: 'jul',
    publicId: 'suspect-05',
    alteredImage: '/most-wanted/5-altered.jpg',
    originalImage: '/most-wanted/5-original.jpg',
    answer: 'Jul',
    acceptedAnswers: ['jul', 'julien mari'],
  },
  {
    id: 'robert-pattinson',
    publicId: 'suspect-06',
    alteredImage: '/most-wanted/6-altered.jpg',
    originalImage: '/most-wanted/6-original.jpg',
    answer: 'Robert Pattinson',
    acceptedAnswers: ['robert pattinson', 'pattinson'],
  },
  {
    id: 'future',
    publicId: 'suspect-07',
    alteredImage: '/most-wanted/7-altered.jpg',
    originalImage: '/most-wanted/7-original.jpg',
    answer: 'Future',
    acceptedAnswers: ['future', 'future hendrix'],
  },
  {
    id: 'ice-spice',
    publicId: 'suspect-08',
    alteredImage: '/most-wanted/8-altered.jpg',
    originalImage: '/most-wanted/8-original.jpg',
    answer: 'Ice Spice',
    acceptedAnswers: ['ice spice', 'icespice'],
  },
]
