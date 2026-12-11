export type FocusRoundDefinition = {
  id: string
  publicId: string
  image: string
  answer: string
  acceptedAnswers: string[]
}

export const focusRounds: FocusRoundDefinition[] = [
  {
    id: 'beyonce',
    publicId: 'focus-01',
    image: '/most-wanted/1-original.jpg',
    answer: 'Beyoncé',
    acceptedAnswers: ['beyonce', 'beyoncé'],
  },
  {
    id: 'zelensky',
    publicId: 'focus-02',
    image: '/most-wanted/2-original.jpg',
    answer: 'Volodymyr Zelensky',
    acceptedAnswers: ['zelensky', 'zelenskyy', 'volodymyr zelensky'],
  },
  {
    id: 'elon-musk',
    publicId: 'focus-03',
    image: '/most-wanted/3-original.jpg',
    answer: 'Elon Musk',
    acceptedAnswers: ['elon musk', 'musk'],
  },
  {
    id: 'mbappe',
    publicId: 'focus-04',
    image: '/most-wanted/4-original.jpg',
    answer: 'Kylian Mbappé',
    acceptedAnswers: ['kylian mbappe', 'mbappe', 'mbappé'],
  },
  {
    id: 'jul',
    publicId: 'focus-05',
    image: '/most-wanted/5-original.jpg',
    answer: 'Jul',
    acceptedAnswers: ['jul'],
  },
  {
    id: 'robert-pattinson',
    publicId: 'focus-06',
    image: '/most-wanted/6-original.jpg',
    answer: 'Robert Pattinson',
    acceptedAnswers: ['robert pattinson', 'pattinson'],
  },
  {
    id: 'future',
    publicId: 'focus-07',
    image: '/most-wanted/7-original.jpg',
    answer: 'Future',
    acceptedAnswers: ['future'],
  },
  {
    id: 'ice-spice',
    publicId: 'focus-08',
    image: '/most-wanted/8-original.jpg',
    answer: 'Ice Spice',
    acceptedAnswers: ['ice spice', 'icespice'],
  },
]
