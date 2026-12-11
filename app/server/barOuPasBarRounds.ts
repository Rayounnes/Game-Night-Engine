export type BarOuPasBarRoundDefinition = {
  id: string
  publicId: string
  line: string
  verdict: 'bar' | 'pas-bar'
  source: string | null
}

export const barOuPasBarRounds: BarOuPasBarRoundDefinition[] = [
  {
    id: 'brocoli',
    publicId: 'bar-01',
    line: 'Tu sers à rien comme un brocoli.',
    verdict: 'bar',
    source: 'Niska — La Moula',
  },
  {
    id: 'bail-moncler',
    publicId: 'bar-02',
    line: 'Elle veut me faire signer un bail, mais je ne suis pas locataire. Tu joues les grandes dames, mais ton sac est Wish, pas Moncler.',
    verdict: 'pas-bar',
    source: null,
  },
  {
    id: 'cirque-du-soleil',
    publicId: 'bar-03',
    line: 'She said my tongue got tricks, call it “Cirque du Soleil”.',
    verdict: 'pas-bar',
    source: null,
  },
  {
    id: 'solutions',
    publicId: 'bar-04',
    line: 'J’ai mangé trop de problèmes, donc j’en chie des solutions.',
    verdict: 'bar',
    source: 'Maître Gims — VQ2PQ',
  },
  {
    id: 'long-story',
    publicId: 'bar-05',
    line: 'I would talk about my dick, but man, that shit be a long story.',
    verdict: 'bar',
    source: 'Lil Wayne — No Worries',
  },
  {
    id: 'reste-au-sol',
    publicId: 'bar-06',
    line: 'Elle rampe pour moi, je lui ai dit : reste au sol.',
    verdict: 'pas-bar',
    source: null,
  },
  {
    id: 'bangkok',
    publicId: 'bar-07',
    line: 'I bang cock in Bangkok.',
    verdict: 'bar',
    source: 'Ludacris — Area Codes',
  },
  {
    id: 'tap-out',
    publicId: 'bar-08',
    line: 'Made her tap out, but she still chasing the thrill.',
    verdict: 'pas-bar',
    source: null,
  },
  {
    id: 'cactus',
    publicId: 'bar-09',
    line: 'Stroke my cactus. It’s lit.',
    verdict: 'bar',
    source: 'Travis Scott — Through the Late Night',
  },
  {
    id: 'sold-out-show',
    publicId: 'bar-10',
    line: 'Had her screaming my name like a sold-out show.',
    verdict: 'pas-bar',
    source: null,
  },
  {
    id: 'silence',
    publicId: 'bar-11',
    line: 'Quand elle s’agenouille, son silence parle mieux que tous ses je t’aime.',
    verdict: 'pas-bar',
    source: null,
  },
  {
    id: 'sans-regles',
    publicId: 'bar-12',
    line: 'Comme Caitlyn Jenner, on a grandi sans règles.',
    verdict: 'bar',
    source: 'Dinos — Presque célèbre',
  },
]
