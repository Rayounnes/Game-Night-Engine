import { randomUUID } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VICE_PRICE_ICONS } from '../src/types.ts'
import { barOuPasBarRounds } from './barOuPasBarRounds.ts'
import { emojiGangTopics } from './emojiGangTopics.ts'
import { alibiScenarios } from './alibiScenarios.ts'
import { dyePackThemes } from './dyePackThemes.ts'
import { focusRounds } from './focusRounds.ts'
import { defaultLoadingTips } from './loadingTips.ts'
import { mostWantedRounds } from './mostWantedRounds.ts'
import { quizQuestions } from './quizQuestions.ts'
import { safeCrackerRounds } from './safeCrackerRounds.ts'
import { streetScrambleRounds } from './streetScrambleRounds.ts'
import { defaultIntros, type IntroSettings } from './intros/index.ts'
import { GAME_KEYS } from './intros/types.ts'
import { theHeistWords } from './theHeistWords.ts'
import { viceFmRounds } from './viceFmRounds.ts'
import { vicePriceRounds } from './vicePriceRounds.ts'

const LEGACY_EMOJI_MAP: Record<string, string> = {
  ship: '🚢',
  snowflake: '❄️',
  heart: '❤️',
  glasses: '👓',
  zap: '⚡',
  castle: '🏰',
  croissant: '🥐',
  landmark: '🏛️',
  'tree-palm': '🌴',
  waves: '🌊',
  sun: '☀️',
  brain: '🧠',
  atom: '⚛️',
  lightbulb: '💡',
  music: '🎵',
  moon: '🌙',
  footprints: '👣',
  'eye-off': '🙈',
  'car-front': '🚗',
  umbrella: '☂️',
  'cloud-rain': '🌧️',
  coffee: '☕',
  dog: '🐶',
  flame: '🔥',
  eye: '👀',
  users: '👫',
}

export const SEGMENT_IDS = [
  'quiz',
  'emoji-films',
  'street',
  'emoji-places',
  'price',
  'bar',
  'emoji-people',
  'wanted',
  'focus',
  'emoji-songs',
  'buyin',
  'heist',
  'safe',
  'dye',
  'alibi',
  'switch',
  'fm',
] as const

export type SegmentId = (typeof SEGMENT_IDS)[number]

export type EndingConfig = {
  // Crew totals are hidden from the TV and phones from `darkFrom` until the finale reveal.
  darkLedger: boolean
  darkFrom: SegmentId
  nightInNumbers: boolean
}

export type LoadingConfig = {
  enabled: boolean
  // One is shown per gap between two games. {joueur} becomes the nickname of a connected player with a crew.
  tips: string[]
}

export type RaidsConfig = {
  enabled: boolean
  // How many gaps of the night get a raid, drawn when the crews are formed.
  count: number
  // Taken from the caught player, so their crew pays.
  finePoints: number
  tapSeconds: number
}

export type SideJobsConfig = {
  enabled: boolean
  // Paid to the owner's crew when their side job is done, shown at the finale.
  points: number
}

export type CrowdBetsConfig = {
  enabled: boolean
  // What a bettor wins or loses for their crew, the same for everybody.
  stakePoints: number
}

export type MolesConfig = {
  enabled: boolean
  // Points moved to the mole's real crew for each completed contract.
  contractPoints: number
  // Extra points when all three contracts are done.
  bonusPoints: number
  // Seconds the Blackout card removes from a crew's next round.
  blackoutSeconds: number
  // The final accusation (a later build) happens before this game. Contracts are drawn from the games before it.
  accusationBefore: SegmentId
  // Games after which the crews hold a silent suspicion vote.
  voteAfter: SegmentId[]
  voteSeconds: number
  // Moved between the crews by a right or a wrong accusation.
  accusationPoints: number
  // Moved back when a Burned Agent or Prove Yourself mission is done.
  missionPoints: number
  // Correct answers in Vice FM that complete a mission.
  missionGoal: number
}

export type LabelsConfig = {
  dark: string
  crew: string
  ledger: string
  fund: string
  take: string
  topCrew: string
}

export type SoundConfig = {
  enabled: boolean
  // 0 to 1.
  volume: number
  // Seconds left when the countdown starts ticking. 0 turns the tick off.
  tickFrom: number
  // A file of the local audio library (/vice-fm/...) looped quietly between games, or null.
  ambienceUrl: string | null
  ambienceVolume: number
}

export type ShowConfig = {
  schemaVersion: 2
  revision: number
  event: {
    title: string
    date: string
    roomCode: string
  }
  teams: {
    pink: { name: string }
    cyan: { name: string }
  }
  buzzer: {
    points: number
  }
  // The six words of the heist theme.
  labels: LabelsConfig
  // The end of the night: dark ledger and night in numbers.
  ending: EndingConfig
  // The traitor in each crew.
  moles: MolesConfig
  // The six who watch a duel may bet on it.
  crowdBets: CrowdBetsConfig
  // The loading screen between two games.
  loading: LoadingConfig
  // Police raids between two games.
  raids: RaidsConfig
  // A secret goal for every loyal player (everyone, with no moles in play).
  sideJobs: SideJobsConfig
  // Short story cards the host plays on the TV before a chapter or a game.
  intros: IntroSettings
  // TV sound. enabled/volume are the starting values of the live mute and volume.
  sound: SoundConfig
  sequence: SegmentId[]
  games: {
    quiz: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      durationMs: number
      scoring: { base: number; speedBonus: number }
      questions: typeof quizQuestions
    }
    emoji: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { award: number; deduct: number }
      topics: typeof emojiGangTopics
    }
    street: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { base: number; speedBonus: number }
      rounds: typeof streetScrambleRounds
    }
    price: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { exact: number; first: number; second: number }
      rounds: typeof vicePriceRounds
    }
    bar: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { base: number; speedBonus: number }
      rounds: typeof barOuPasBarRounds
    }
    wanted: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { base: number; speedBonus: number }
      rounds: typeof mostWantedRounds
    }
    focus: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { base: number; speedBonus: number }
      maxBlurPx: number
      rounds: typeof focusRounds
    }
    heist: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      durationMs: number
      transitionMs: number
      turns: number
      wordsPerTurn: number
      pointsPerWord: number
      // Mot de passe: words each crew starts. Total words = 2 x this.
      wordsPerCrew: number
      // Mot de passe: points for a find on try 1, 2, 3... (100 = $10K). Past the last, the word is lost.
      attemptValues: number[]
      words: string[]
    }
    buyin: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      durationMs: number
      step: number
      maxBet: number
    }
    alibi: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      prepDurationMs: number
      answerDurationMs: number
      transitionMs: number
      turns: number
      questionsPerTurn: number
      matchPoints: number
      scenarios: typeof alibiScenarios
    }
    dye: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      // shortcut: min/max are the old random fuse, unused since the fixed round time; kept so old shows still validate.
      minDurationMs: number
      maxDurationMs: number
      // Fixed time per round. Never sent to a screen; the TV only hears the explosion.
      roundDurationMs: number
      transitionMs: number
      penalty: number
      themes: typeof dyePackThemes
    }
    safe: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      lockoutMs: number
      scoring: { first: number; second: number }
      rounds: typeof safeCrackerRounds
    }
    switch: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      bluffDurationMs: number
      transitionMs: number
      points: number
    }
    fm: {
      name: string
      // Short heist step shown above the game title. Empty hides it.
      beat: string
      mini: boolean
      miniRounds: number
      durationMs: number
      transitionMs: number
      scoring: { base: number; speedBonus: number }
      rounds: typeof viceFmRounds
    }
  }
}

export type PublicShowSettings = Pick<ShowConfig, 'event' | 'teams' | 'buzzer' | 'sound' | 'labels' | 'ending' | 'moles' | 'crowdBets' | 'loading' | 'raids' | 'sideJobs' | 'intros' | 'sequence' | 'revision'> & {
  gameNames: {
    quiz: string
    emoji: string
    street: string
    price: string
    bar: string
    wanted: string
    focus: string
    heist: string
    safe: string
    dye: string
    alibi: string
    buyin: string
    switch: string
    fm: string
  }
  emojiTopicNames: Record<'films' | 'places' | 'people' | 'songs' | 'memes', string>
  beats: Record<'quiz' | 'emoji' | 'street' | 'price' | 'bar' | 'wanted' | 'focus' | 'heist' | 'safe' | 'dye' | 'alibi' | 'buyin' | 'switch' | 'fm', string>
  emojiTopicBeats: Record<'films' | 'places' | 'people' | 'songs' | 'memes', string>
  // Segments of the show order that currently play as mini events.
  miniSegments: SegmentId[]
}

export const MINI_GAME_KEYS = ['emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'safe', 'dye', 'fm'] as const
export type MiniGameKey = (typeof MINI_GAME_KEYS)[number]

export function miniGameKeyForSegment(segment: string): MiniGameKey | null {
  if (segment.startsWith('emoji-')) return 'emoji'
  return (MINI_GAME_KEYS as readonly string[]).includes(segment) ? segment as MiniGameKey : null
}

const __dirname = dirname(fileURLToPath(import.meta.url))
const defaultDataDirectory = join(__dirname, '..', 'data')
const dataDirectory = process.env.SHOW_CONFIG_DATA_DIR ?? defaultDataDirectory
const backupDirectory = join(dataDirectory, 'backups')
const uploadedMediaDirectory = join(dataDirectory, 'media')
const configPath = join(dataDirectory, 'show.json')
const tempPath = join(dataDirectory, 'show.json.tmp')
const maxBackups = 50

export const defaultShowConfig: ShowConfig = {
  schemaVersion: 2,
  revision: 1,
  event: {
    title: 'GAME NIGHT - VICE CITY BABY',
    date: '2027-01-01',
    roomCode: 'VICE27',
  },
  teams: {
    pink: { name: 'VICE' },
    cyan: { name: 'CITY' },
  },
  buzzer: {
    points: 100,
  },
  labels: {
    dark: 'Dark ledger',
    crew: 'Crew',
    ledger: 'Crew ledger',
    fund: 'Heist Fund',
    take: 'Final Take',
    topCrew: 'Top crew',
  },
  ending: {
    darkLedger: true,
    darkFrom: 'fm',
    nightInNumbers: true,
  },
  moles: {
    enabled: true,
    contractPoints: 500,
    bonusPoints: 500,
    blackoutSeconds: 5,
    accusationBefore: 'fm',
    voteAfter: ['street', 'focus'],
    voteSeconds: 30,
    accusationPoints: 1000,
    missionPoints: 500,
    missionGoal: 2,
  },
  crowdBets: {
    enabled: true,
    stakePoints: 50,
  },
  loading: {
    enabled: true,
    tips: [...defaultLoadingTips],
  },
  raids: {
    enabled: true,
    count: 3,
    finePoints: 100,
    tapSeconds: 8,
  },
  intros: defaultIntros(),
  sideJobs: {
    enabled: true,
    points: 250,
  },
  sound: {
    enabled: true,
    volume: 0.7,
    tickFrom: 10,
    ambienceUrl: null,
    ambienceVolume: 0.25,
  },
  // The order of the night. Segments left out stay available to add back in the admin.
  sequence: [
    'quiz',
    'emoji-films',
    'wanted',
    'focus',
    'price',
    'street',
    'alibi',
    'safe',
    'buyin',
    'heist',
    'dye',
    'fm',
    'switch',
  ],
  games: {
    quiz: {
      name: 'Vice Quiz',
      beat: 'Recruitment',
      durationMs: 20_000,
      scoring: { base: 100, speedBonus: 50 },
      questions: structuredClone(quizQuestions),
    },
    emoji: {
      name: 'Emoji Gang',
      beat: 'Intel Drop',
      mini: true,
      miniRounds: 2,
      durationMs: 20_000,
      transitionMs: 4_000,
      scoring: { award: 50, deduct: 25 },
      topics: structuredClone(emojiGangTopics),
    },
    street: {
      name: 'Street Scramble',
      beat: 'Crack the Cipher',
      mini: true,
      miniRounds: 2,
      durationMs: 30_000,
      transitionMs: 4_000,
      scoring: { base: 50, speedBonus: 50 },
      rounds: structuredClone(streetScrambleRounds),
    },
    price: {
      name: 'Vice Price',
      beat: 'The Fence',
      mini: false,
      miniRounds: 2,
      durationMs: 30_000,
      transitionMs: 4_000,
      scoring: { exact: 250, first: 200, second: 100 },
      rounds: structuredClone(vicePriceRounds),
    },
    bar: {
      name: 'Bar ou pas Bar',
      beat: 'Go or No-Go',
      mini: false,
      miniRounds: 2,
      durationMs: 25_000,
      transitionMs: 4_000,
      scoring: { base: 50, speedBonus: 50 },
      rounds: structuredClone(barOuPasBarRounds),
    },
    wanted: {
      name: 'Most Wanted',
      beat: 'The Mark',
      mini: false,
      miniRounds: 2,
      durationMs: 30_000,
      transitionMs: 4_000,
      scoring: { base: 50, speedBonus: 50 },
      rounds: structuredClone(mostWantedRounds),
    },
    focus: {
      name: 'Vice Focus',
      beat: 'Surveillance',
      mini: true,
      miniRounds: 2,
      durationMs: 20_000,
      transitionMs: 4_000,
      scoring: { base: 100, speedBonus: 200 },
      maxBlurPx: 42,
      rounds: structuredClone(focusRounds),
    },
    heist: {
      name: 'The Heist',
      beat: 'Vault Breach',
      durationMs: 60_000,
      transitionMs: 4_000,
      turns: 4,
      wordsPerTurn: 10,
      pointsPerWord: 100,
      wordsPerCrew: 5,
      attemptValues: [100, 80, 60, 40, 20],
      words: [...theHeistWords],
    },
    buyin: {
      name: 'The Buy-In',
      beat: 'The Bet',
      durationMs: 30_000,
      step: 250,
      maxBet: 1_000,
    },
    alibi: {
      name: 'The Alibi',
      beat: 'Cover Story',
      prepDurationMs: 45_000,
      answerDurationMs: 25_000,
      transitionMs: 4_000,
      turns: 2,
      questionsPerTurn: 3,
      matchPoints: 150,
      scenarios: structuredClone(alibiScenarios),
    },
    dye: {
      name: 'Dye Pack',
      beat: 'Rigged Bag',
      mini: true,
      miniRounds: 2,
      minDurationMs: 20_000,
      maxDurationMs: 45_000,
      roundDurationMs: 60_000,
      transitionMs: 4_000,
      penalty: 250,
      themes: structuredClone(dyePackThemes),
    },
    safe: {
      name: 'Safe Cracker',
      beat: 'Vault Door',
      mini: true,
      miniRounds: 2,
      durationMs: 90_000,
      transitionMs: 4_000,
      lockoutMs: 5_000,
      scoring: { first: 300, second: 150 },
      rounds: structuredClone(safeCrackerRounds),
    },
    switch: {
      name: 'The Switch',
      beat: 'The Split',
      bluffDurationMs: 20_000,
      transitionMs: 4_000,
      points: 500,
    },
    fm: {
      name: 'Vice FM',
      beat: 'The Getaway',
      mini: false,
      miniRounds: 2,
      durationMs: 60_000,
      transitionMs: 5_000,
      scoring: { base: 100, speedBonus: 50 },
      rounds: structuredClone(viceFmRounds),
    },
  },
}

// Constants used while loading must exist before the first load below.
const SCHEMA_VERSION = 2
const BEAT_GAME_KEYS = ['quiz', 'emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'heist', 'safe', 'dye', 'alibi', 'buyin', 'switch', 'fm'] as const
// Segments introduced by schema version 2, in the order they are inserted.
// buyin goes right before heist; the others go right after it.
const SCHEMA_V2_SEGMENTS_AFTER_HEIST: SegmentId[] = ['safe', 'dye', 'alibi']

let currentConfig = loadConfig()

export function getShowConfig(): ShowConfig {
  return currentConfig
}

export function getPublicShowSettings(): PublicShowSettings {
  return {
    revision: currentConfig.revision,
    event: structuredClone(currentConfig.event),
    teams: structuredClone(currentConfig.teams),
    buzzer: structuredClone(currentConfig.buzzer),
    sound: structuredClone(currentConfig.sound),
    labels: structuredClone(currentConfig.labels),
    ending: structuredClone(currentConfig.ending),
    moles: structuredClone(currentConfig.moles),
    crowdBets: structuredClone(currentConfig.crowdBets),
    loading: structuredClone(currentConfig.loading),
    raids: structuredClone(currentConfig.raids),
    sideJobs: structuredClone(currentConfig.sideJobs),
    intros: structuredClone(currentConfig.intros),
    sequence: [...currentConfig.sequence],
    gameNames: {
      quiz: currentConfig.games.quiz.name,
      emoji: currentConfig.games.emoji.name,
      street: currentConfig.games.street.name,
      price: currentConfig.games.price.name,
      bar: currentConfig.games.bar.name,
      wanted: currentConfig.games.wanted.name,
      focus: currentConfig.games.focus.name,
      heist: currentConfig.games.heist.name,
      safe: currentConfig.games.safe.name,
      dye: currentConfig.games.dye.name,
      alibi: currentConfig.games.alibi.name,
      buyin: currentConfig.games.buyin.name,
      switch: currentConfig.games.switch.name,
      fm: currentConfig.games.fm.name,
    },
    miniSegments: currentConfig.sequence.filter((segment) => {
      const key = miniGameKeyForSegment(segment)
      return key !== null && currentConfig.games[key].mini
    }),
    beats: {
      quiz: currentConfig.games.quiz.beat,
      emoji: currentConfig.games.emoji.beat,
      street: currentConfig.games.street.beat,
      price: currentConfig.games.price.beat,
      bar: currentConfig.games.bar.beat,
      wanted: currentConfig.games.wanted.beat,
      focus: currentConfig.games.focus.beat,
      heist: currentConfig.games.heist.beat,
      safe: currentConfig.games.safe.beat,
      dye: currentConfig.games.dye.beat,
      alibi: currentConfig.games.alibi.beat,
      buyin: currentConfig.games.buyin.beat,
      switch: currentConfig.games.switch.beat,
      fm: currentConfig.games.fm.beat,
    },
    emojiTopicBeats: {
      films: currentConfig.games.emoji.topics.films!.beat,
      places: currentConfig.games.emoji.topics.places!.beat,
      people: currentConfig.games.emoji.topics.people!.beat,
      songs: currentConfig.games.emoji.topics.songs!.beat,
      memes: currentConfig.games.emoji.topics.memes!.beat,
    },
    emojiTopicNames: {
      films: currentConfig.games.emoji.topics.films!.label,
      places: currentConfig.games.emoji.topics.places!.label,
      people: currentConfig.games.emoji.topics.people!.label,
      songs: currentConfig.games.emoji.topics.songs!.label,
      memes: currentConfig.games.emoji.topics.memes!.label,
    },
  }
}

export type LocalMediaLibrary = {
  mostWanted: string[]
  vicePrice: string[]
  viceFm: string[]
  viceFmCovers: string[]
  intros: string[]
  uploaded: string[]
}

export type ConfigBackup = {
  id: string
  revision: number
  savedAt: number
}

export function listLocalMedia(): LocalMediaLibrary {
  const bundledImages = listMediaDirectory(
    join(__dirname, '..', 'public'),
    'most-wanted',
    /\.(?:jpe?g|png|webp|gif)$/i,
  )
  const bundledProductImages = listMediaDirectory(
    join(__dirname, '..', 'public'),
    'vice-price',
    /\.(?:jpe?g|png|webp|gif)$/i,
  )
  const bundledAudio = listMediaDirectory(
    join(__dirname, '..', 'public'),
    'vice-fm',
    /\.(?:mp3|m4a|wav|aac)$/i,
  )
  const uploadedImages = listMediaDirectory(
    uploadedMediaDirectory,
    'most-wanted',
    /\.(?:jpe?g|png|webp|gif)$/i,
  )
  const uploadedProductImages = listMediaDirectory(
    uploadedMediaDirectory,
    'vice-price',
    /\.(?:jpe?g|png|webp|gif)$/i,
  )
  const uploadedAudio = listMediaDirectory(
    uploadedMediaDirectory,
    'vice-fm',
    /\.(?:mp3|m4a|wav|aac)$/i,
  )
  const uploadedCovers = listMediaDirectory(
    uploadedMediaDirectory,
    'vice-fm',
    /\.(?:jpe?g|png|webp|gif)$/i,
  )
  const uploadedIntros = listMediaDirectory(
    uploadedMediaDirectory,
    'intros',
    /\.(?:jpe?g|png|webp|gif)$/i,
  )
  return {
    intros: uploadedIntros,
    mostWanted: [...bundledImages, ...uploadedImages],
    vicePrice: [...bundledProductImages, ...uploadedProductImages],
    viceFm: [...bundledAudio, ...uploadedAudio],
    viceFmCovers: uploadedCovers,
    uploaded: [...uploadedImages, ...uploadedProductImages, ...uploadedAudio, ...uploadedCovers, ...uploadedIntros],
  }
}

export function getUploadedMediaDirectory(kind: 'most-wanted' | 'vice-price' | 'vice-fm' | 'intros'): string {
  return join(uploadedMediaDirectory, kind)
}

export function uploadLocalMedia(request: unknown):
  | { ok: true; path: string; media: LocalMediaLibrary }
  | { ok: false; errors: string[] } {
  if (!isRecord(request)) return { ok: false, errors: ['Fichier invalide.'] }
  const kind = request.kind
  const filename = request.filename
  const base64 = request.base64
  if (kind !== 'most-wanted' && kind !== 'vice-price' && kind !== 'vice-fm' && kind !== 'intros') {
    return { ok: false, errors: ['Type de média invalide.'] }
  }
  if (typeof filename !== 'string' || filename.length < 1 || filename.length > 180) {
    return { ok: false, errors: ['Nom de fichier invalide.'] }
  }
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
    return { ok: false, errors: ['Contenu du fichier invalide.'] }
  }

  // A Vice FM cover is a picture in the vice-fm folder.
  const coverKind = kind === 'vice-fm' && request.cover === true
  const imageKind = kind === 'most-wanted' || kind === 'vice-price' || kind === 'intros' || coverKind
  const maxBytes = imageKind ? 10 * 1024 * 1024 : 25 * 1024 * 1024
  if (base64.length > Math.ceil(maxBytes * 4 / 3) + 4) {
    return { ok: false, errors: [`Le fichier dépasse ${imageKind ? '10' : '25'} Mo.`] }
  }
  const bytes = Buffer.from(base64, 'base64')
  if (bytes.length < 8 || bytes.length > maxBytes) {
    return { ok: false, errors: ['Taille de fichier invalide.'] }
  }

  const extension = imageKind
    ? detectImageExtension(bytes)
    : detectAudioExtension(bytes)
  if (!extension) {
    return { ok: false, errors: [imageKind
      ? 'Format image refusé. Utilise JPG, PNG, WebP ou GIF.'
      : 'Format audio refusé. Utilise MP3, M4A, WAV ou AAC.'] }
  }

  const baseName = filename
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'media'
  // A cover name must not hint at the song, so it ignores the original filename.
  // A clip name must not hint at the song either.
  const clipKind = kind === 'vice-fm' && request.clip === true && !imageKind
  const storedFilename = coverKind
    ? `cover-${randomUUID()}.${extension}`
    : clipKind
    ? `clip-${randomUUID()}.${extension}`
    : `${baseName}-${randomUUID().slice(0, 8)}.${extension}`
  const directory = getUploadedMediaDirectory(kind)
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  writeFileSync(join(directory, storedFilename), bytes, { mode: 0o600 })
  const path = `/${kind}/${storedFilename}`
  return { ok: true, path, media: listLocalMedia() }
}

export function deleteLocalMedia(path: unknown):
  | { ok: true; media: LocalMediaLibrary }
  | { ok: false; errors: string[] } {
  if (typeof path !== 'string' || !/^\/(most-wanted|vice-price|vice-fm|intros)\/[\w.-]+$/.test(path)) {
    return { ok: false, errors: ['Chemin média invalide.'] }
  }
  if (!listLocalMedia().uploaded.includes(path)) {
    return { ok: false, errors: ['Seuls les fichiers importés peuvent être supprimés.'] }
  }
  if (isMediaReferenced(path)) {
    return { ok: false, errors: ['Ce fichier est encore utilisé par une manche.'] }
  }
  const [, kind, filename] = path.split('/')
  const filePath = join(
    getUploadedMediaDirectory(kind as 'most-wanted' | 'vice-price' | 'vice-fm' | 'intros'),
    filename,
  )
  if (!existsSync(filePath)) return { ok: false, errors: ['Fichier introuvable.'] }
  unlinkSync(filePath)
  return { ok: true, media: listLocalMedia() }
}

export function listShowConfigBackups(): ConfigBackup[] {
  return listBackups()
    .map((id) => {
      const match = id.match(/^show-(\d+)-(\d+)-/)
      return {
        id,
        revision: Number(match?.[1] ?? 0),
        savedAt: Number(match?.[2] ?? 0),
      }
    })
    .reverse()
}

export function restoreShowConfigBackup(
  backupId: unknown,
  expectedRevision: number,
): { ok: true; config: ShowConfig } | { ok: false; errors: string[] } {
  if (typeof backupId !== 'string' || !/^show-\d+-\d+-[a-f0-9]+\.json$/.test(backupId)) {
    return { ok: false, errors: ['Version sauvegardée invalide.'] }
  }
  const backupPath = join(backupDirectory, backupId)
  if (!existsSync(backupPath)) return { ok: false, errors: ['Version sauvegardée introuvable.'] }
  try {
    const candidate = migrateShowConfig(
      JSON.parse(readFileSync(backupPath, 'utf8')) as unknown,
    ) as ShowConfig
    candidate.revision = expectedRevision
    return saveShowConfig(candidate, expectedRevision)
  } catch (error) {
    return { ok: false, errors: [`Impossible de restaurer cette version : ${String(error)}`] }
  }
}

export function getDefaultShowConfig(): ShowConfig {
  return structuredClone(defaultShowConfig)
}

// A song needs only artist, title, multiplier, clips and cover. The old fields get neutral values.
function fillViceFmDefaults(rounds: unknown[]) {
  for (const round of rounds) {
    if (!isRecord(round)) continue
    if (typeof round.modeLabel !== 'string') round.modeLabel = 'Piste'
    if (typeof round.prompt !== 'string') round.prompt = 'Trouve le titre ou l’artiste.'
    if (typeof round.clueText !== 'string') round.clueText = null
    if (!Array.isArray(round.acceptedAnswers)) {
      round.acceptedAnswers = typeof round.title === 'string' ? [round.title] : []
    }
  }
}

// Old shows have no intros: every missing piece gets its default, what the owner saved stays.
// Shows saved before card kinds (title/line/icon cards) are turned into the new shape:
// a chapter keeps one title card; a game gets a title card, then each old line as a rule.
function fillIntroDefaults(target: Record<string, unknown>) {
  const defaults = defaultIntros()
  const saved = isRecord(target.intros) ? target.intros : {}
  const savedGames = isRecord(saved.gameIntros) ? saved.gameIntros : {}
  const savedChapterIntros = isRecord(saved.chapterIntros) ? saved.chapterIntros : {}
  const chapters = Array.isArray(saved.chapters) ? saved.chapters : defaults.chapters
  const games = isRecord(target.games) ? target.games : {}
  const chapterIntros: Record<string, unknown> = {}
  for (const chapter of chapters) {
    if (!isRecord(chapter) || typeof chapter.id !== 'string') continue
    const cards = savedChapterIntros[chapter.id]
    chapterIntros[chapter.id] = Array.isArray(cards)
      ? migrateIntroCards(cards, 'chapter', false)
      : defaults.chapterIntros[chapter.id] ?? []
  }
  const gameIntros: Record<string, unknown> = {}
  for (const key of GAME_KEYS) {
    const cards = savedGames[key]
    const mini = isRecord(games[key]) && games[key].mini === true
    gameIntros[key] = Array.isArray(cards) ? migrateIntroCards(cards, 'game', mini) : defaults.gameIntros[key]
  }
  target.intros = { chapters, chapterIntros, gameIntros }
}

function migrateIntroCards(cards: unknown[], kind: 'chapter' | 'game', mini: boolean): unknown[] {
  if (cards.length === 0 || cards.every((card) => isRecord(card) && typeof card.kind === 'string')) return cards
  const old = cards.filter(isRecord)
  const first = old[0]
  if (!first) return []
  const title = { kind: 'title', title: first.title, line: '' }
  if (kind === 'chapter') return [title]
  const rules = old
    .filter((card) => typeof card.line === 'string' && card.line.trim() !== '')
    .map((card) => ({ kind: 'rule', title: card.title, line: card.line }))
  return [title, ...rules.slice(0, mini ? 1 : 3)]
}

function validateIntroCard(card: unknown, path: string, errors: string[]) {
  if (!isRecord(card)) {
    errors.push(`${path} doit être un objet.`)
    return
  }
  if (card.kind !== 'title' && card.kind !== 'story' && card.kind !== 'rule') {
    errors.push(`${path}.kind doit être title, story ou rule.`)
    return
  }
  validateText(card.title, `${path}.title`, 1, 24, errors)
  if (card.kind === 'title') {
    if (card.line !== '' && card.line !== undefined) validateText(card.line, `${path}.line`, 0, 60, errors)
  } else {
    validateText(card.line, `${path}.line`, 1, card.kind === 'story' ? 90 : 60, errors)
  }
  if (card.icon !== undefined) validateText(card.icon, `${path}.icon`, 1, 40, errors)
  if (card.image !== undefined) {
    const directory = typeof card.image === 'string' ? card.image.split('/')[1] ?? '' : ''
    validateMediaPath(card.image, `${path}.image`, ['most-wanted', 'vice-price', 'intros'].includes(directory) ? directory : 'most-wanted', errors)
  }
}

// Chapter: exactly one title card. Game: title, then 0-2 story, then 0-3 rule, at most 6.
// A mini game plays only the title card and its first rule (the owner may switch a game to mini later,
// so extra cards are kept, not refused).
function validateIntroCards(cards: unknown, path: string, kind: 'chapter' | 'game', errors: string[]) {
  if (!Array.isArray(cards)) {
    errors.push(`${path} doit être une liste de cartes.`)
    return
  }
  cards.forEach((card, index) => validateIntroCard(card, `${path}[${index}]`, errors))
  if (cards.length === 0) return
  const kinds = cards.map((card) => (isRecord(card) ? card.kind : null))
  if (kinds[0] !== 'title' || kinds.slice(1).includes('title')) errors.push(`${path} commence par une seule carte title.`)
  if (kind === 'chapter') {
    if (cards.length !== 1) errors.push(`${path} doit contenir une seule carte title.`)
    return
  }
  const rest = kinds.slice(1)
  const stories = rest.filter((item) => item === 'story').length
  const rules = rest.filter((item) => item === 'rule').length
  if (rest.lastIndexOf('story') > rest.indexOf('rule') && rest.includes('rule')) errors.push(`${path} : les cartes story viennent avant les cartes rule.`)
  if (cards.length > 6 || stories > 2 || rules > 3) errors.push(`${path} : au plus 2 story, 3 rule et 6 cartes.`)
}

function validateIntros(value: unknown, errors: string[]) {
  if (value === undefined) return // old shows: filled with defaults on load and save
  if (!isRecord(value) || !Array.isArray(value.chapters) || !isRecord(value.chapterIntros) || !isRecord(value.gameIntros)) {
    errors.push('intros doit contenir chapters, chapterIntros et gameIntros.')
    return
  }
  value.chapters.forEach((chapter, index) => {
    if (!isRecord(chapter) || typeof chapter.id !== 'string' || typeof chapter.name !== 'string' || !Array.isArray(chapter.games)) {
      errors.push(`intros.chapters[${index}] doit avoir id, name et games.`)
    }
  })
  for (const [id, cards] of Object.entries(value.chapterIntros)) validateIntroCards(cards, `intros.chapterIntros.${id}`, 'chapter', errors)
  for (const [key, cards] of Object.entries(value.gameIntros)) validateIntroCards(cards, `intros.gameIntros.${key}`, 'game', errors)
}

// A Most Wanted suspect needs only pictures and the shown answer. Old typed-answer lists stay as saved.
function fillMostWantedDefaults(rounds: unknown[]) {
  for (const round of rounds) {
    if (!isRecord(round)) continue
    if (!Array.isArray(round.acceptedAnswers)) {
      round.acceptedAnswers = typeof round.answer === 'string' ? [round.answer] : []
    }
  }
}

export function saveShowConfig(
  candidate: unknown,
  expectedRevision: number,
): { ok: true; config: ShowConfig } | { ok: false; errors: string[] } {
  if (expectedRevision !== currentConfig.revision) {
    return { ok: false, errors: ['La configuration a été modifiée ailleurs. Recharge la page.'] }
  }

  const errors = validateShowConfig(candidate)
  if (errors.length > 0) return { ok: false, errors }

  const nextConfig = structuredClone(candidate as ShowConfig)
  fillViceFmDefaults(nextConfig.games.fm.rounds)
  fillMostWantedDefaults(nextConfig.games.wanted.rounds)
  fillIntroDefaults(nextConfig as unknown as Record<string, unknown>)
  nextConfig.revision = currentConfig.revision + 1
  ensureDirectories()
  backupCurrentConfig()
  writeJsonAtomically(nextConfig)
  currentConfig = nextConfig
  pruneBackups()
  return { ok: true, config: structuredClone(currentConfig) }
}

export function resetShowConfig(
  expectedRevision: number,
): { ok: true; config: ShowConfig } | { ok: false; errors: string[] } {
  const next = getDefaultShowConfig()
  next.revision = expectedRevision
  return saveShowConfig(next, expectedRevision)
}

export function validateShowConfig(value: unknown): string[] {
  const errors: string[] = []
  if (!isRecord(value)) return ['La configuration doit être un objet JSON.']
  if (value.schemaVersion !== 2) errors.push('schemaVersion doit valoir 2.')
  if (!Number.isInteger(value.revision) || Number(value.revision) < 1) {
    errors.push('revision doit être un entier positif.')
  }

  const event = isRecord(value.event) ? value.event : null
  if (!event) {
    errors.push('event est obligatoire.')
  } else {
    validateText(event.title, 'event.title', 1, 80, errors)
    validateText(event.date, 'event.date', 1, 40, errors)
    if (typeof event.roomCode !== 'string' || !/^[A-Z0-9]{4,8}$/.test(event.roomCode)) {
      errors.push('event.roomCode doit contenir 4 à 8 lettres ou chiffres majuscules.')
    }
  }

  const teams = isRecord(value.teams) ? value.teams : null
  for (const team of ['pink', 'cyan'] as const) {
    const entry = teams && isRecord(teams[team]) ? teams[team] : null
    validateText(entry?.name, `teams.${team}.name`, 1, 24, errors)
  }

  const buzzer = isRecord(value.buzzer) ? value.buzzer : null
  if (!buzzer) {
    errors.push('buzzer est obligatoire.')
  } else {
    validateInteger(buzzer.points, 'buzzer.points', 0, 10_000, errors)
  }

  const labels = isRecord(value.labels) ? value.labels : null
  if (!labels) {
    errors.push('labels est obligatoire.')
  } else {
    for (const key of ['dark', 'crew', 'ledger', 'fund', 'take', 'topCrew']) {
      validateText(labels[key], `labels.${key}`, 1, 24, errors)
    }
  }

  const sound = isRecord(value.sound) ? value.sound : null
  if (!sound) {
    errors.push('sound est obligatoire.')
  } else {
    if (typeof sound.enabled !== 'boolean') errors.push('sound.enabled doit être vrai ou faux.')
    validateUnitNumber(sound.volume, 'sound.volume', errors)
    validateInteger(sound.tickFrom, 'sound.tickFrom', 0, 30, errors)
    validateUnitNumber(sound.ambienceVolume, 'sound.ambienceVolume', errors)
    if (sound.ambienceUrl !== null) validateMediaPath(sound.ambienceUrl, 'sound.ambienceUrl', 'vice-fm', errors)
  }

  if (!Array.isArray(value.sequence)) {
    errors.push('sequence doit être une liste.')
  } else {
    const sequence = value.sequence
    if (sequence.length < 2) errors.push('sequence doit contenir au moins deux segments.')
    if (sequence[0] !== 'quiz') errors.push('Vice Quiz doit rester le premier segment.')
    if (sequence.at(-1) === 'buyin') errors.push('The Buy-In ne peut pas être le dernier segment : il faut un jeu sur lequel miser.')
    const unknown = sequence.filter((segment) => !SEGMENT_IDS.includes(segment as SegmentId))
    if (unknown.length > 0) errors.push(`Segments inconnus : ${unknown.join(', ')}.`)
    if (new Set(sequence).size !== sequence.length) errors.push('Chaque segment ne peut apparaître qu’une fois.')
  }

  const ending = isRecord(value.ending) ? value.ending : null
  if (!ending) {
    errors.push('ending est obligatoire.')
  } else {
    if (typeof ending.darkLedger !== 'boolean') errors.push('ending.darkLedger doit être vrai ou faux.')
    if (typeof ending.nightInNumbers !== 'boolean') errors.push('ending.nightInNumbers doit être vrai ou faux.')
    if (typeof ending.darkFrom !== 'string' || !SEGMENT_IDS.includes(ending.darkFrom as SegmentId)) {
      errors.push('ending.darkFrom doit être un jeu de la soirée.')
    } else if (ending.darkFrom === 'quiz') {
      errors.push('Les comptes ne peuvent pas être scellés dès Vice Quiz.')
    } else if (ending.darkLedger === true && Array.isArray(value.sequence)) {
      const darkIndex = value.sequence.indexOf(ending.darkFrom)
      // A start game that is not in the show order is allowed: the ledger simply never goes dark.
      const buyInIndex = value.sequence.indexOf('buyin')
      if (darkIndex >= 0 && buyInIndex >= 0 && buyInIndex >= darkIndex) {
        errors.push('The Buy-In ne peut pas être joué quand les comptes sont déjà scellés : sa mise dépend du total du crew.')
      }
    }
  }

  const raids = isRecord(value.raids) ? value.raids : null
  if (!raids) {
    errors.push('raids est obligatoire.')
  } else {
    if (typeof raids.enabled !== 'boolean') errors.push('raids.enabled doit être vrai ou faux.')
    validateInteger(raids.count, 'raids.count', 0, 10, errors)
    validateInteger(raids.finePoints, 'raids.finePoints', 0, 1000, errors)
    validateInteger(raids.tapSeconds, 'raids.tapSeconds', 3, 20, errors)
  }

  const loading = isRecord(value.loading) ? value.loading : null
  if (!loading) {
    errors.push('loading est obligatoire.')
  } else {
    if (typeof loading.enabled !== 'boolean') errors.push('loading.enabled doit être vrai ou faux.')
    if (!Array.isArray(loading.tips) || loading.tips.length > 60) {
      errors.push('loading.tips doit être une liste de 0 à 60 phrases.')
    } else if (loading.tips.some((tip) => typeof tip !== 'string' || tip.length < 1 || tip.length > 160)) {
      errors.push('loading.tips : chaque phrase doit contenir entre 1 et 160 caractères.')
    }
  }

  validateIntros(value.intros, errors)
  const sideJobs = isRecord(value.sideJobs) ? value.sideJobs : null
  if (!sideJobs) {
    errors.push('sideJobs est obligatoire.')
  } else {
    if (typeof sideJobs.enabled !== 'boolean') errors.push('sideJobs.enabled doit être vrai ou faux.')
    validateInteger(sideJobs.points, 'sideJobs.points', 0, 2000, errors)
  }

  const crowdBets = isRecord(value.crowdBets) ? value.crowdBets : null
  if (!crowdBets) {
    errors.push('crowdBets est obligatoire.')
  } else {
    if (typeof crowdBets.enabled !== 'boolean') errors.push('crowdBets.enabled doit être vrai ou faux.')
    validateInteger(crowdBets.stakePoints, 'crowdBets.stakePoints', 0, 1000, errors)
  }

  const moles = isRecord(value.moles) ? value.moles : null
  if (!moles) {
    errors.push('moles est obligatoire.')
  } else {
    if (typeof moles.enabled !== 'boolean') errors.push('moles.enabled doit être vrai ou faux.')
    for (const key of ['contractPoints', 'bonusPoints'] as const) {
      const amount = moles[key]
      if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0 || amount > 5000) {
        errors.push(`moles.${key} doit être un entier entre 0 et 5000.`)
      }
    }
    const seconds = moles.blackoutSeconds
    if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < 1 || seconds > 30) {
      errors.push('moles.blackoutSeconds doit être un entier entre 1 et 30.')
    }
    if (typeof moles.accusationBefore !== 'string' || !SEGMENT_IDS.includes(moles.accusationBefore as SegmentId)) {
      errors.push('moles.accusationBefore doit être un jeu de la soirée.')
    } else if (moles.accusationBefore === 'quiz') {
      errors.push('L’accusation ne peut pas avoir lieu avant Vice Quiz.')
    } else if (moles.enabled === true && Array.isArray(value.sequence) && !value.sequence.includes(moles.accusationBefore)) {
      errors.push('moles.accusationBefore doit être un jeu de l’ordre de la soirée quand les taupes sont actives.')
    }
    validateInteger(moles.voteSeconds, 'moles.voteSeconds', 10, 120, errors)
    validateInteger(moles.accusationPoints, 'moles.accusationPoints', 0, 5000, errors)
    validateInteger(moles.missionPoints, 'moles.missionPoints', 0, typeof moles.accusationPoints === 'number' ? moles.accusationPoints : 5000, errors)
    validateInteger(moles.missionGoal, 'moles.missionGoal', 1, 5, errors)
    if (!Array.isArray(moles.voteAfter)) {
      errors.push('moles.voteAfter doit être une liste de jeux.')
    } else {
      const seen = new Set<unknown>()
      for (const game of moles.voteAfter) {
        if (typeof game !== 'string' || !SEGMENT_IDS.includes(game as SegmentId)) {
          errors.push('moles.voteAfter ne peut contenir que des jeux de la soirée.')
          break
        }
        if (seen.has(game)) { errors.push('moles.voteAfter ne peut pas contenir deux fois le même jeu.'); break }
        seen.add(game)
        if (game === 'quiz') { errors.push('Aucun vote ne peut suivre Vice Quiz.'); break }
        if (moles.enabled === true && Array.isArray(value.sequence)) {
          const at = value.sequence.indexOf(game)
          const accusationAt = value.sequence.indexOf(moles.accusationBefore)
          if (at < 0) { errors.push('moles.voteAfter doit contenir des jeux de l’ordre de la soirée.'); break }
          if (accusationAt >= 0 && at >= accusationAt) { errors.push('Un vote doit suivre un jeu joué avant l’accusation.'); break }
        }
      }
    }
  }

  const games = isRecord(value.games) ? value.games : null
  if (!games) return [...errors, 'games est obligatoire.']

  for (const key of BEAT_GAME_KEYS) {
    const game = isRecord(games[key]) ? games[key] : null
    validateBeat(game?.beat, `games.${key}.beat`, errors)
  }
  validateTimedGame(games.quiz, 'games.quiz', errors)
  const quiz = isRecord(games.quiz) ? games.quiz : null
  const quizQuestionsValue = quiz?.questions
  if (!Array.isArray(quizQuestionsValue) || quizQuestionsValue.length < 1) {
    errors.push('games.quiz.questions doit contenir au moins une question.')
  } else {
    quizQuestionsValue.forEach((question, index) => {
      const path = `games.quiz.questions[${index}]`
      if (!isRecord(question)) return errors.push(`${path} doit être un objet.`)
      validateText(question.id, `${path}.id`, 1, 80, errors)
      validateText(question.prompt, `${path}.prompt`, 1, 500, errors)
      if (!Array.isArray(question.options) || question.options.length !== 4) {
        errors.push(`${path}.options doit contenir exactement quatre réponses.`)
      } else {
        question.options.forEach((option, optionIndex) => {
          validateText(option, `${path}.options[${optionIndex}]`, 1, 200, errors)
        })
      }
      if (!Number.isInteger(question.correctIndex) || Number(question.correctIndex) < 0 || Number(question.correctIndex) > 3) {
        errors.push(`${path}.correctIndex doit être compris entre 0 et 3.`)
      }
    })
  }

  validateTimedGame(games.emoji, 'games.emoji', errors, true, ['award', 'deduct'])
  const emoji = isRecord(games.emoji) ? games.emoji : null
  if (!emoji || !isRecord(emoji.topics)) {
    errors.push('games.emoji.topics est obligatoire.')
  } else {
    for (const topicId of ['films', 'places', 'people', 'songs', 'memes']) {
      const topic = isRecord(emoji.topics[topicId]) ? emoji.topics[topicId] : null
      if (!topic || !Array.isArray(topic.clues) || topic.clues.length < 1) {
        errors.push(`games.emoji.topics.${topicId}.clues doit contenir au moins un indice.`)
      } else {
        validateText(topic.label, `games.emoji.topics.${topicId}.label`, 1, 60, errors)
        validateBeat(topic.beat, `games.emoji.topics.${topicId}.beat`, errors)
        validateText(topic.prompt, `games.emoji.topics.${topicId}.prompt`, 1, 200, errors)
        validateText(topic.placeholder, `games.emoji.topics.${topicId}.placeholder`, 1, 100, errors)
        validateText(topic.instruction, `games.emoji.topics.${topicId}.instruction`, 1, 240, errors)
        validateText(topic.tvPrompt, `games.emoji.topics.${topicId}.tvPrompt`, 1, 240, errors)
        topic.clues.forEach((clue, index) => {
          const cluePath = `games.emoji.topics.${topicId}.clues[${index}]`
          validateAnswerItem(clue, cluePath, errors)
          if (isRecord(clue)) validateText(clue.emojis, `${cluePath}.emojis`, 1, 80, errors)
        })
        validateUniqueIds(topic.clues, `games.emoji.topics.${topicId}.clues`, errors)
        validateUniquePublicIds(topic.clues, `games.emoji.topics.${topicId}.clues`, errors)
      }
    }
  }

  validateTimedGame(games.street, 'games.street', errors, true)
  validateRoundList(games.street, 'rounds', 'games.street.rounds', errors, (round, path, list) => {
    if (!isRecord(round)) return list.push(`${path} doit être un objet.`)
    validateText(round.id, `${path}.id`, 1, 80, list)
    validateText(round.publicId, `${path}.publicId`, 1, 100, list)
    validateText(round.scrambled, `${path}.scrambled`, 1, 60, list)
    validateText(round.answer, `${path}.answer`, 1, 200, list)
  })

  validateTimedGame(games.price, 'games.price', errors, true, ['exact', 'first', 'second'])
  validateRoundList(games.price, 'rounds', 'games.price.rounds', errors, (round, path, list) => {
    if (!isRecord(round)) return list.push(`${path} doit être un objet.`)
    validateText(round.id, `${path}.id`, 1, 80, list)
    validateText(round.publicId, `${path}.publicId`, 1, 100, list)
    validateText(round.name, `${path}.name`, 1, 160, list)
    validateText(round.detail, `${path}.detail`, 1, 300, list)
    if (round.image !== null) {
      validateMediaPath(round.image, `${path}.image`, 'vice-price', list)
    }
    if (!VICE_PRICE_ICONS.some((allowed) => allowed === round.icon)) {
      list.push(`${path}.icon contient une icône inconnue.`)
    }
    validateInteger(round.priceCents, `${path}.priceCents`, 1, 1_000_000_000, list)
  })

  validateTimedGame(games.bar, 'games.bar', errors, true)
  validateRoundList(games.bar, 'rounds', 'games.bar.rounds', errors, (round, path, list) => {
    if (!isRecord(round)) return list.push(`${path} doit être un objet.`)
    validateText(round.id, `${path}.id`, 1, 80, list)
    validateText(round.publicId, `${path}.publicId`, 1, 100, list)
    validateText(round.line, `${path}.line`, 1, 500, list)
    if (round.verdict !== 'bar' && round.verdict !== 'pas-bar') {
      list.push(`${path}.verdict doit valoir bar ou pas-bar.`)
    }
    if (round.source !== null) validateText(round.source, `${path}.source`, 1, 200, list)
  })

  validateTimedGame(games.wanted, 'games.wanted', errors, true)
  validateRoundList(games.wanted, 'rounds', 'games.wanted.rounds', errors, (round, path, list) => {
    // Accepted answers are optional: players buzz and the host rules by hand.
    if (!isRecord(round)) {
      list.push(`${path} doit être un objet.`)
      return
    }
    validateText(round.id, `${path}.id`, 1, 80, list)
    if ('publicId' in round) validateText(round.publicId, `${path}.publicId`, 1, 100, list)
    validateText(round.answer, `${path}.answer`, 1, 200, list)
    if (Array.isArray(round.acceptedAnswers)) {
      round.acceptedAnswers.forEach((answer, index) => {
        validateText(answer, `${path}.acceptedAnswers[${index}]`, 1, 200, list)
      })
    }
    validateMediaPath(round.alteredImage, `${path}.alteredImage`, 'most-wanted', list)
    validateMediaPath(round.originalImage, `${path}.originalImage`, 'most-wanted', list)
  })

  validateTimedGame(games.focus, 'games.focus', errors, true)
  const focus = isRecord(games.focus) ? games.focus : null
  if (focus) validateInteger(focus.maxBlurPx, 'games.focus.maxBlurPx', 5, 100, errors)
  validateRoundList(games.focus, 'rounds', 'games.focus.rounds', errors, (round, path, list) => {
    validateAnswerItem(round, path, list)
    if (!isRecord(round)) return
    validateMediaPath(round.image, `${path}.image`, 'most-wanted', list)
  })

  const heist = isRecord(games.heist) ? games.heist : null
  if (!heist) {
    errors.push('games.heist doit être un objet.')
  } else {
    validateText(heist.name, 'games.heist.name', 1, 40, errors)
    validateInteger(heist.durationMs, 'games.heist.durationMs', 3_000, 300_000, errors)
    validateInteger(heist.transitionMs, 'games.heist.transitionMs', 0, 15_000, errors)
    validateInteger(heist.pointsPerWord, 'games.heist.pointsPerWord', 0, 10_000, errors)
    validateInteger(heist.turns, 'games.heist.turns', 2, 20, errors)
    validateInteger(heist.wordsPerTurn, 'games.heist.wordsPerTurn', 1, 50, errors)
    validateInteger(heist.wordsPerCrew, 'games.heist.wordsPerCrew', 1, 20, errors)
    if (!Array.isArray(heist.attemptValues) || heist.attemptValues.length < 1 || heist.attemptValues.length > 10) {
      errors.push('games.heist.attemptValues doit être une liste de 1 à 10 montants.')
    } else {
      heist.attemptValues.forEach((value, index) => validateInteger(value, `games.heist.attemptValues[${index}]`, 0, 10_000, errors))
    }
    if (Number.isInteger(heist.wordsPerCrew) && Array.isArray(heist.words) && heist.words.length < Number(heist.wordsPerCrew) * 2) {
      errors.push('The Heist doit avoir assez de mots pour les deux crews.')
    }
    if (!Array.isArray(heist.words)) {
      errors.push('games.heist.words doit être une liste.')
    } else {
      heist.words.forEach((word, index) => validateText(word, `games.heist.words[${index}]`, 1, 100, errors))
      if (Number.isInteger(heist.turns) && Number.isInteger(heist.wordsPerTurn) && heist.words.length < Number(heist.turns) * Number(heist.wordsPerTurn)) {
        errors.push('The Heist doit avoir assez de mots pour toutes les manches.')
      }
    }
  }

  validateSafeCracker(games.safe, errors)
  validateDyePack(games.dye, errors)
  validateAlibi(games.alibi, errors)
  validateBuyIn(games.buyin, errors)

  const switchGame = isRecord(games.switch) ? games.switch : null
  if (!switchGame) {
    errors.push('games.switch doit être un objet.')
  } else {
    validateText(switchGame.name, 'games.switch.name', 1, 40, errors)
    validateInteger(switchGame.bluffDurationMs, 'games.switch.bluffDurationMs', 5_000, 120_000, errors)
    validateInteger(switchGame.transitionMs, 'games.switch.transitionMs', 0, 15_000, errors)
    validateInteger(switchGame.points, 'games.switch.points', 0, 10_000, errors)
  }

  validateTimedGame(games.fm, 'games.fm', errors, true)
  validateRoundList(games.fm, 'rounds', 'games.fm.rounds', errors, (round, path, list) => {
    // Mode, instruction, text clue and accepted answers are optional: the host rules by hand.
    if (!isRecord(round)) {
      list.push(`${path} doit être un objet.`)
      return
    }
    validateText(round.id, `${path}.id`, 1, 80, list)
    if ('publicId' in round) validateText(round.publicId, `${path}.publicId`, 1, 100, list)
    validateText(round.title, `${path}.title`, 1, 200, list)
    if (round.modeLabel !== undefined) validateText(round.modeLabel, `${path}.modeLabel`, 1, 80, list)
    if (round.prompt !== undefined) validateText(round.prompt, `${path}.prompt`, 1, 300, list)
    if (Array.isArray(round.acceptedAnswers)) {
      round.acceptedAnswers.forEach((answer, index) => {
        validateText(answer, `${path}.acceptedAnswers[${index}]`, 1, 200, list)
      })
    }
    validateText(round.artist, `${path}.artist`, 1, 200, list)
    if (round.clueText !== null && round.clueText !== undefined) {
      validateText(round.clueText, `${path}.clueText`, 1, 500, list)
    }
    if (round.audioUrl === null && (typeof round.clueText !== 'string' || !round.clueText.trim())) {
      list.push(`${path} doit avoir un extrait audio ou un indice texte.`)
    }
    if (round.multiplier !== 1 && round.multiplier !== 2) {
      list.push(`${path}.multiplier doit valoir 1 ou 2.`)
    }
    for (const field of ['audioUrl', 'revealAudioUrl'] as const) {
      const mediaPath = round[field]
      if (mediaPath !== null) validateMediaPath(mediaPath, `${path}.${field}`, 'vice-fm', list)
    }
    if (round.coverUrl !== null) {
      validateMediaPath(round.coverUrl, `${path}.coverUrl`, 'vice-fm', list)
      if (typeof round.coverUrl === 'string' && !/\.(?:jpe?g|png|webp|gif)$/i.test(round.coverUrl)) {
        list.push(`${path}.coverUrl doit être une image.`)
      }
    }
    if (round.palette !== null) {
      const palette = isRecord(round.palette) ? round.palette : null
      if (!palette || (['primary', 'secondary', 'text'] as const).some(
        (key) => typeof palette[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(palette[key] as string),
      )) list.push(`${path}.palette doit contenir trois couleurs #rrggbb.`)
    }
  })

  for (const key of MINI_GAME_KEYS) {
    const game = isRecord(games[key]) ? games[key] : null
    if (!game) continue
    if (typeof game.mini !== 'boolean') errors.push(`games.${key}.mini doit être vrai ou faux.`)
    validateInteger(game.miniRounds, `games.${key}.miniRounds`, 1, 20, errors)
  }

  validateUniqueIds(quizQuestionsValue, 'games.quiz.questions', errors)
  validateUniqueIds(isRecord(games.street) ? games.street.rounds : null, 'games.street.rounds', errors)
  validateUniquePublicIds(isRecord(games.street) ? games.street.rounds : null, 'games.street.rounds', errors)
  validateUniqueIds(isRecord(games.price) ? games.price.rounds : null, 'games.price.rounds', errors)
  validateUniquePublicIds(isRecord(games.price) ? games.price.rounds : null, 'games.price.rounds', errors)
  validateUniqueIds(isRecord(games.bar) ? games.bar.rounds : null, 'games.bar.rounds', errors)
  validateUniquePublicIds(isRecord(games.bar) ? games.bar.rounds : null, 'games.bar.rounds', errors)
  validateUniqueIds(isRecord(games.wanted) ? games.wanted.rounds : null, 'games.wanted.rounds', errors)
  validateUniquePublicIds(isRecord(games.wanted) ? games.wanted.rounds : null, 'games.wanted.rounds', errors)
  validateUniqueIds(isRecord(games.focus) ? games.focus.rounds : null, 'games.focus.rounds', errors)
  validateUniquePublicIds(isRecord(games.focus) ? games.focus.rounds : null, 'games.focus.rounds', errors)
  validateUniqueIds(isRecord(games.fm) ? games.fm.rounds : null, 'games.fm.rounds', errors)
  validateUniquePublicIds(isRecord(games.fm) ? games.fm.rounds : null, 'games.fm.rounds', errors)

  return errors.slice(0, 100)
}

function validateBuyIn(value: unknown, errors: string[]) {
  const buyin = isRecord(value) ? value : null
  if (!buyin) {
    errors.push('games.buyin doit être un objet.')
    return
  }
  validateText(buyin.name, 'games.buyin.name', 1, 40, errors)
  validateInteger(buyin.durationMs, 'games.buyin.durationMs', 5_000, 120_000, errors)
  validateInteger(buyin.step, 'games.buyin.step', 1, 10_000, errors)
  validateInteger(buyin.maxBet, 'games.buyin.maxBet', 0, 100_000, errors)
  if (Number.isInteger(buyin.step) && Number.isInteger(buyin.maxBet) && Number(buyin.maxBet) % Number(buyin.step) !== 0) {
    errors.push('games.buyin.maxBet doit être un multiple de games.buyin.step.')
  }
}

function validateAlibi(value: unknown, errors: string[]) {
  const alibi = isRecord(value) ? value : null
  if (!alibi) {
    errors.push('games.alibi doit être un objet.')
    return
  }
  validateText(alibi.name, 'games.alibi.name', 1, 40, errors)
  validateInteger(alibi.prepDurationMs, 'games.alibi.prepDurationMs', 5_000, 180_000, errors)
  validateInteger(alibi.answerDurationMs, 'games.alibi.answerDurationMs', 5_000, 120_000, errors)
  validateInteger(alibi.transitionMs, 'games.alibi.transitionMs', 0, 15_000, errors)
  validateInteger(alibi.turns, 'games.alibi.turns', 1, 8, errors)
  validateInteger(alibi.questionsPerTurn, 'games.alibi.questionsPerTurn', 1, 6, errors)
  validateInteger(alibi.matchPoints, 'games.alibi.matchPoints', 0, 10_000, errors)
  if (!Array.isArray(alibi.scenarios) || alibi.scenarios.length < 1) {
    errors.push('games.alibi.scenarios doit contenir au moins un scénario.')
    return
  }
  alibi.scenarios.forEach((scenario, index) => {
    const path = `games.alibi.scenarios[${index}]`
    if (!isRecord(scenario)) return errors.push(`${path} doit être un objet.`)
    validateText(scenario.id, `${path}.id`, 1, 80, errors)
    validateText(scenario.prompt, `${path}.prompt`, 1, 300, errors)
    if (!Array.isArray(scenario.questions) || scenario.questions.length < 1 || scenario.questions.length > 8) {
      errors.push(`${path}.questions doit contenir entre 1 et 8 questions.`)
    } else {
      scenario.questions.forEach((question, questionIndex) => {
        validateText(question, `${path}.questions[${questionIndex}]`, 1, 200, errors)
      })
    }
  })
  validateUniqueIds(alibi.scenarios, 'games.alibi.scenarios', errors)
}

function validateDyePack(value: unknown, errors: string[]) {
  const dye = isRecord(value) ? value : null
  if (!dye) {
    errors.push('games.dye doit être un objet.')
    return
  }
  validateText(dye.name, 'games.dye.name', 1, 40, errors)
  validateInteger(dye.minDurationMs, 'games.dye.minDurationMs', 5_000, 120_000, errors)
  const minimum = Number.isInteger(dye.minDurationMs) ? Number(dye.minDurationMs) : 5_000
  validateInteger(dye.maxDurationMs, 'games.dye.maxDurationMs', minimum, 180_000, errors)
  validateInteger(dye.roundDurationMs, 'games.dye.roundDurationMs', 10_000, 300_000, errors)
  validateInteger(dye.transitionMs, 'games.dye.transitionMs', 0, 15_000, errors)
  validateInteger(dye.penalty, 'games.dye.penalty', 0, 10_000, errors)
  if (!Array.isArray(dye.themes) || dye.themes.length < 1) {
    errors.push('games.dye.themes doit contenir au moins un thème.')
  } else {
    dye.themes.forEach((theme, index) => {
      const path = `games.dye.themes[${index}]`
      if (!isRecord(theme)) return errors.push(`${path} doit être un objet.`)
      validateText(theme.id, `${path}.id`, 1, 80, errors)
      validateText(theme.theme, `${path}.theme`, 1, 120, errors)
    })
    validateUniqueIds(dye.themes, 'games.dye.themes', errors)
  }
}

function validateSafeCracker(value: unknown, errors: string[]) {
  const safe = isRecord(value) ? value : null
  if (!safe) {
    errors.push('games.safe doit être un objet.')
    return
  }
  validateText(safe.name, 'games.safe.name', 1, 40, errors)
  validateInteger(safe.durationMs, 'games.safe.durationMs', 10_000, 300_000, errors)
  validateInteger(safe.transitionMs, 'games.safe.transitionMs', 0, 15_000, errors)
  validateInteger(safe.lockoutMs, 'games.safe.lockoutMs', 0, 60_000, errors)
  const scoring = isRecord(safe.scoring) ? safe.scoring : null
  if (!scoring) {
    errors.push('games.safe.scoring doit être un objet.')
  } else {
    validateInteger(scoring.first, 'games.safe.scoring.first', 0, 10_000, errors)
    validateInteger(scoring.second, 'games.safe.scoring.second', 0, 10_000, errors)
  }
  validateRoundList(safe, 'rounds', 'games.safe.rounds', errors, (round, path, list) => {
    if (!isRecord(round)) return list.push(`${path} doit être un objet.`)
    validateText(round.id, `${path}.id`, 1, 80, list)
    const kinds: unknown[] = []
    const lengths: number[] = []
    for (const team of ['pink', 'cyan'] as const) {
      const crewSafe = isRecord(round[team]) ? round[team] : null
      if (!crewSafe) return list.push(`${path}.${team} doit être un objet.`)
      kinds.push(crewSafe.kind)
      if (crewSafe.kind === 'word') {
        if (typeof crewSafe.code !== 'string' || !/^[A-Z]{4,8}$/.test(crewSafe.code)) {
          list.push(`${path}.${team}.code doit être un mot de 4 à 8 lettres majuscules, sans accent.`)
        } else {
          lengths.push(crewSafe.code.length)
        }
      } else if (crewSafe.kind === 'code') {
        if (typeof crewSafe.code !== 'string' || !/^\d{4}$/.test(crewSafe.code)) {
          list.push(`${path}.${team}.code doit contenir exactement quatre chiffres.`)
        }
      } else {
        list.push(`${path}.${team}.kind doit valoir « code » ou « word ».`)
      }
      if (!Array.isArray(crewSafe.clues) || crewSafe.clues.length < 2 || crewSafe.clues.length > 6) {
        list.push(`${path}.${team}.clues doit contenir entre 2 et 6 indices.`)
      } else {
        crewSafe.clues.forEach((clue, index) => {
          validateText(clue, `${path}.${team}.clues[${index}]`, 1, 200, list)
        })
      }
    }
    // The phones show one keypad and one length per round.
    if (kinds[0] !== kinds[1]) list.push(`${path} : les deux crews doivent avoir le même type de coffre.`)
    if (lengths.length === 2 && lengths[0] !== lengths[1]) {
      list.push(`${path} : les deux mots doivent avoir le même nombre de lettres.`)
    }
  })
  validateUniqueIds(safe.rounds, 'games.safe.rounds', errors)
}

function upgradeSequenceToV2(sequence: string[]) {
  if (!sequence.includes('buyin')) {
    const heistIndex = sequence.indexOf('heist')
    const fmIndex = sequence.indexOf('fm')
    sequence.splice(heistIndex >= 0 ? heistIndex : fmIndex >= 0 ? fmIndex : sequence.length, 0, 'buyin')
  }
  let cursor = sequence.indexOf('heist')
  for (const segment of SCHEMA_V2_SEGMENTS_AFTER_HEIST) {
    if (sequence.includes(segment)) {
      cursor = sequence.indexOf(segment)
      continue
    }
    if (cursor >= 0) {
      sequence.splice(cursor + 1, 0, segment)
      cursor += 1
    } else {
      const fmIndex = sequence.indexOf('fm')
      sequence.splice(fmIndex >= 0 ? fmIndex : sequence.length, 0, segment)
    }
  }
}

function migrateShowConfig(value: unknown): unknown {
  if (!isRecord(value) || !isRecord(value.games)) return value
  const migrated = structuredClone(value)
  if (!isRecord(migrated.buzzer)) migrated.buzzer = structuredClone(defaultShowConfig.buzzer)
  // Field-level fill: saved shows from before the ending have no dark ledger settings.
  const savedEnding = isRecord(migrated.ending) ? migrated.ending : {}
  const endingDefaults = defaultShowConfig.ending
  migrated.ending = {
    darkLedger: typeof savedEnding.darkLedger === 'boolean' ? savedEnding.darkLedger : endingDefaults.darkLedger,
    darkFrom: typeof savedEnding.darkFrom === 'string' ? savedEnding.darkFrom : endingDefaults.darkFrom,
    nightInNumbers: typeof savedEnding.nightInNumbers === 'boolean' ? savedEnding.nightInNumbers : endingDefaults.nightInNumbers,
  }
  const savedMoles = isRecord(migrated.moles) ? migrated.moles : {}
  const moleDefaults = defaultShowConfig.moles
  const savedOrder: unknown[] | null = Array.isArray(migrated.sequence) ? migrated.sequence : null
  // An old show without Vice FM gets its last game, so the saved order stays valid.
  const accusationBefore = typeof savedMoles.accusationBefore === 'string'
    ? savedMoles.accusationBefore
    : savedOrder && !savedOrder.includes(moleDefaults.accusationBefore)
      ? (savedOrder.at(-1) as SegmentId)
      : moleDefaults.accusationBefore
  // A default vote point is kept only where the saved order allows it: the game is played, before the accusation.
  const accusationAt = savedOrder ? savedOrder.indexOf(accusationBefore) : -1
  const defaultVoteAfter = (moleDefaults.voteAfter as SegmentId[]).filter((game) => {
    if (!savedOrder) return true
    const at = savedOrder.indexOf(game)
    return at >= 0 && (accusationAt < 0 || at < accusationAt)
  })
  migrated.moles = {
    enabled: typeof savedMoles.enabled === 'boolean' ? savedMoles.enabled : moleDefaults.enabled,
    contractPoints: typeof savedMoles.contractPoints === 'number' ? savedMoles.contractPoints : moleDefaults.contractPoints,
    bonusPoints: typeof savedMoles.bonusPoints === 'number' ? savedMoles.bonusPoints : moleDefaults.bonusPoints,
    blackoutSeconds: typeof savedMoles.blackoutSeconds === 'number' ? savedMoles.blackoutSeconds : moleDefaults.blackoutSeconds,
    voteAfter: Array.isArray(savedMoles.voteAfter) ? savedMoles.voteAfter : defaultVoteAfter,
    voteSeconds: typeof savedMoles.voteSeconds === 'number' ? savedMoles.voteSeconds : moleDefaults.voteSeconds,
    accusationPoints: typeof savedMoles.accusationPoints === 'number' ? savedMoles.accusationPoints : moleDefaults.accusationPoints,
    missionPoints: typeof savedMoles.missionPoints === 'number' ? savedMoles.missionPoints : moleDefaults.missionPoints,
    missionGoal: typeof savedMoles.missionGoal === 'number' ? savedMoles.missionGoal : moleDefaults.missionGoal,
    accusationBefore,
  }
  const savedRaids = isRecord(migrated.raids) ? migrated.raids : {}
  const raidDefaults = defaultShowConfig.raids
  migrated.raids = {
    enabled: typeof savedRaids.enabled === 'boolean' ? savedRaids.enabled : raidDefaults.enabled,
    count: typeof savedRaids.count === 'number' ? savedRaids.count : raidDefaults.count,
    finePoints: typeof savedRaids.finePoints === 'number' ? savedRaids.finePoints : raidDefaults.finePoints,
    tapSeconds: typeof savedRaids.tapSeconds === 'number' ? savedRaids.tapSeconds : raidDefaults.tapSeconds,
  }
  const savedLoading = isRecord(migrated.loading) ? migrated.loading : {}
  migrated.loading = {
    enabled: typeof savedLoading.enabled === 'boolean' ? savedLoading.enabled : defaultShowConfig.loading.enabled,
    tips: Array.isArray(savedLoading.tips) ? savedLoading.tips : [...defaultShowConfig.loading.tips],
  }
  fillIntroDefaults(migrated)
  const savedSideJobs = isRecord(migrated.sideJobs) ? migrated.sideJobs : {}
  const sideJobsDefaults = defaultShowConfig.sideJobs
  migrated.sideJobs = {
    enabled: typeof savedSideJobs.enabled === 'boolean' ? savedSideJobs.enabled : sideJobsDefaults.enabled,
    points: typeof savedSideJobs.points === 'number' ? savedSideJobs.points : sideJobsDefaults.points,
  }
  const savedBets = isRecord(migrated.crowdBets) ? migrated.crowdBets : {}
  const betDefaults = defaultShowConfig.crowdBets
  migrated.crowdBets = {
    enabled: typeof savedBets.enabled === 'boolean' ? savedBets.enabled : betDefaults.enabled,
    stakePoints: typeof savedBets.stakePoints === 'number' ? savedBets.stakePoints : betDefaults.stakePoints,
  }
  // Field-level fill: saved shows from before the heist theme have no labels or beats.
  const savedLabels = isRecord(migrated.labels) ? migrated.labels : {}
  const labelDefaults = defaultShowConfig.labels
  migrated.labels = Object.fromEntries(
    (Object.keys(labelDefaults) as Array<keyof typeof labelDefaults>).map((key) => [
      key,
      typeof savedLabels[key] === 'string' ? savedLabels[key] : labelDefaults[key],
    ]),
  )
  // Mot de passe fields: saved shows from before it get the defaults.
  const savedHeist = isRecord(migrated.games) && isRecord(migrated.games.heist) ? migrated.games.heist : null
  if (savedHeist) {
    if (!Number.isInteger(savedHeist.wordsPerCrew)) savedHeist.wordsPerCrew = defaultShowConfig.games.heist.wordsPerCrew
    if (!Array.isArray(savedHeist.attemptValues)) savedHeist.attemptValues = [...defaultShowConfig.games.heist.attemptValues]
  }
  for (const key of BEAT_GAME_KEYS) {
    const game = migrated.games[key]
    if (isRecord(game) && typeof game.beat !== 'string') game.beat = defaultShowConfig.games[key].beat
  }
  const migratedEmoji = migrated.games.emoji
  if (isRecord(migratedEmoji) && isRecord(migratedEmoji.topics)) {
    for (const [topicId, topic] of Object.entries(migratedEmoji.topics)) {
      if (isRecord(topic) && typeof topic.beat !== 'string') {
        topic.beat = (emojiGangTopics as Record<string, { beat: string } | undefined>)[topicId]?.beat ?? ''
      }
    }
  }
  // Field-level fill: saved shows from before the sound work have no sound block, or a partial one.
  const soundDefaults = defaultShowConfig.sound
  const savedSound = isRecord(migrated.sound) ? migrated.sound : {}
  migrated.sound = {
    enabled: typeof savedSound.enabled === 'boolean' ? savedSound.enabled : soundDefaults.enabled,
    volume: typeof savedSound.volume === 'number' ? savedSound.volume : soundDefaults.volume,
    tickFrom: Number.isInteger(savedSound.tickFrom) ? savedSound.tickFrom : soundDefaults.tickFrom,
    ambienceUrl: typeof savedSound.ambienceUrl === 'string' ? savedSound.ambienceUrl : soundDefaults.ambienceUrl,
    ambienceVolume: typeof savedSound.ambienceVolume === 'number'
      ? savedSound.ambienceVolume
      : soundDefaults.ambienceVolume,
  }
  const emoji = isRecord(migrated.games.emoji) ? migrated.games.emoji : null
  const emojiScoring = emoji && isRecord(emoji.scoring) ? emoji.scoring : null
  if (emojiScoring && (!Number.isInteger(emojiScoring.award) || !Number.isInteger(emojiScoring.deduct))) {
    const base = Number.isInteger(emojiScoring.base) ? Number(emojiScoring.base) : 25
    const speedBonus = Number.isInteger(emojiScoring.speedBonus) ? Number(emojiScoring.speedBonus) : 25
    emojiScoring.award = base + speedBonus
    emojiScoring.deduct = base
  }
  if (emoji && isRecord(emoji.topics)) {
    for (const topic of Object.values(emoji.topics)) {
      if (!isRecord(topic)) continue
      if (typeof topic.instruction === 'string' && topic.instruction.includes('Tape ')) {
        const items = typeof topic.itemsLabel === 'string' ? topic.itemsLabel : 'réponses'
        topic.instruction = `Deux ${items}. Buzze, puis réponds à voix haute.`
      }
      if (typeof topic.tvPrompt === 'string' && topic.tvPrompt.includes('Tape ')) {
        topic.tvPrompt = 'Buzze sur ton téléphone.'
      }
      if (Array.isArray(topic.clues)) {
        for (const clue of topic.clues) {
          if (!isRecord(clue) || typeof clue.emojis === 'string') continue
          const legacyIcons = Array.isArray(clue.icons) ? clue.icons : []
          clue.emojis = legacyIcons
            .map((icon) => typeof icon === 'string' ? LEGACY_EMOJI_MAP[icon] : undefined)
            .filter((emoji): emoji is string => Boolean(emoji))
            .join(' ') || '❓'
          delete clue.icons
        }
      }
    }
  }
  if (!isRecord(migrated.games.bar)) migrated.games.bar = structuredClone(defaultShowConfig.games.bar)
  if (!isRecord(migrated.games.focus)) migrated.games.focus = structuredClone(defaultShowConfig.games.focus)
  if (!isRecord(migrated.games.switch)) migrated.games.switch = structuredClone(defaultShowConfig.games.switch)
  // Older Vice FM rounds have no cover and no palette.
  if (isRecord(migrated.games.fm) && Array.isArray(migrated.games.fm.rounds)) {
    for (const round of migrated.games.fm.rounds) {
      if (!isRecord(round)) continue
      if (!('coverUrl' in round)) round.coverUrl = null
      if (!('palette' in round)) round.palette = null
    }
    fillViceFmDefaults(migrated.games.fm.rounds)
  }
  if (isRecord(migrated.games.wanted) && Array.isArray(migrated.games.wanted.rounds)) {
    fillMostWantedDefaults(migrated.games.wanted.rounds)
  }
  if (isRecord(migrated.games.price) && Array.isArray(migrated.games.price.rounds)) {
    for (const round of migrated.games.price.rounds) {
      if (isRecord(round) && !('image' in round)) round.image = null
    }
  }
  if (!isRecord(migrated.games.safe)) migrated.games.safe = structuredClone(defaultShowConfig.games.safe)
  // Safes saved before word rounds have no kind: they are digit codes.
  if (Array.isArray(migrated.games.safe.rounds)) {
    for (const round of migrated.games.safe.rounds) {
      if (!isRecord(round)) continue
      for (const team of ['pink', 'cyan'] as const) {
        const crewSafe = round[team]
        if (isRecord(crewSafe) && !('kind' in crewSafe)) crewSafe.kind = 'code'
      }
    }
  }
  // Field-level fill, whatever the schema version: older files have no mini settings.
  for (const key of MINI_GAME_KEYS) {
    const game = migrated.games[key]
    if (!isRecord(game)) continue
    if (typeof game.mini !== 'boolean') game.mini = defaultShowConfig.games[key].mini
    if (!Number.isInteger(game.miniRounds)) game.miniRounds = defaultShowConfig.games[key].miniRounds
  }
  if (!isRecord(migrated.games.dye)) migrated.games.dye = structuredClone(defaultShowConfig.games.dye)
  if (!Number.isInteger(migrated.games.dye.roundDurationMs)) migrated.games.dye.roundDurationMs = defaultShowConfig.games.dye.roundDurationMs
  if (!isRecord(migrated.games.alibi)) migrated.games.alibi = structuredClone(defaultShowConfig.games.alibi)
  if (!isRecord(migrated.games.buyin)) migrated.games.buyin = structuredClone(defaultShowConfig.games.buyin)
  // Segments are only inserted while upgrading a version 1 file, once. A version 2 file keeps
  // exactly the sequence the owner saved, even when a segment was removed on purpose.
  const legacyVersion = !Number.isInteger(migrated.schemaVersion) || Number(migrated.schemaVersion) < 2
  if (legacyVersion && Array.isArray(migrated.sequence)) {
    migrated.sequence = migrated.sequence.filter((segment) => segment !== 'emoji-memes')
    if (!migrated.sequence.includes('bar')) {
      const priceIndex = migrated.sequence.indexOf('price')
      migrated.sequence.splice(priceIndex >= 0 ? priceIndex + 1 : 1, 0, 'bar')
    }
    if (!migrated.sequence.includes('focus')) {
      const wantedIndex = migrated.sequence.indexOf('wanted')
      migrated.sequence.splice(wantedIndex >= 0 ? wantedIndex + 1 : migrated.sequence.length - 1, 0, 'focus')
    }
    if (!migrated.sequence.includes('switch')) {
      const fmIndex = migrated.sequence.indexOf('fm')
      migrated.sequence.splice(fmIndex >= 0 ? fmIndex : migrated.sequence.length, 0, 'switch')
    }
    upgradeSequenceToV2(migrated.sequence)
  }
  if (legacyVersion) migrated.schemaVersion = SCHEMA_VERSION
  return migrated
}

function loadConfig(): ShowConfig {
  ensureDirectories()
  if (!existsSync(configPath)) return getDefaultShowConfig()
  try {
    const parsed = migrateShowConfig(JSON.parse(readFileSync(configPath, 'utf8')) as unknown)
    const errors = validateShowConfig(parsed)
    if (errors.length > 0) throw new Error(errors.join(' '))
    return parsed as ShowConfig
  } catch (error) {
    console.error(`Invalid show configuration: ${String(error)}`)
    for (const backup of listBackups().reverse()) {
      try {
        const parsed = migrateShowConfig(
          JSON.parse(readFileSync(join(backupDirectory, backup), 'utf8')) as unknown,
        )
        if (validateShowConfig(parsed).length === 0) return parsed as ShowConfig
      } catch {
        // Try the next backup.
      }
    }
    return getDefaultShowConfig()
  }
}

function writeJsonAtomically(config: ShowConfig) {
  writeFileSync(tempPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tempPath, configPath)
}

function backupCurrentConfig() {
  const filename = `show-${currentConfig.revision}-${Date.now()}-${randomUUID().slice(0, 8)}.json`
  const backupPath = join(backupDirectory, filename)
  if (existsSync(configPath)) {
    copyFileSync(configPath, backupPath)
  } else {
    writeFileSync(backupPath, `${JSON.stringify(currentConfig, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    })
  }
}

function pruneBackups() {
  const backups = listBackups()
  for (const backup of backups.slice(0, Math.max(0, backups.length - maxBackups))) {
    unlinkSync(join(backupDirectory, backup))
  }
}

function listBackups(): string[] {
  return readdirSync(backupDirectory)
    .filter((filename) => /^show-\d+-\d+-[a-f0-9]+\.json$/.test(filename))
    .sort((left, right) => backupTimestamp(left) - backupTimestamp(right))
}

function backupTimestamp(filename: string): number {
  return Number(filename.match(/^show-\d+-(\d+)-/)?.[1] ?? 0)
}

function listMediaDirectory(root: string, directory: string, pattern: RegExp): string[] {
  const mediaDirectory = join(root, directory)
  if (!existsSync(mediaDirectory)) return []
  return readdirSync(mediaDirectory)
    .filter((filename) => pattern.test(filename))
    .sort((left, right) => left.localeCompare(right, 'fr'))
    .map((filename) => `/${directory}/${filename}`)
}

function detectImageExtension(bytes: Buffer): 'jpg' | 'png' | 'webp' | 'gif' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  const header = bytes.subarray(0, 12).toString('ascii')
  if (header.startsWith('GIF87a') || header.startsWith('GIF89a')) return 'gif'
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'webp'
  return null
}

function detectAudioExtension(bytes: Buffer): 'mp3' | 'm4a' | 'wav' | 'aac' | null {
  const header = bytes.subarray(0, 12).toString('ascii')
  if (header.startsWith('ID3')) return 'mp3'
  if (bytes[0] === 0xff && (bytes[1]! & 0xf6) === 0xf0) return 'aac'
  if (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) return 'mp3'
  if (header.startsWith('RIFF') && header.slice(8, 12) === 'WAVE') return 'wav'
  if (header.slice(4, 8) === 'ftyp') return 'm4a'
  return null
}

function isMediaReferenced(path: string): boolean {
  return currentConfig.games.price.rounds.some(
    (round) => round.image === path,
  ) || currentConfig.games.wanted.rounds.some(
    (round) => round.alteredImage === path || round.originalImage === path,
  ) || currentConfig.games.focus.rounds.some(
    (round) => round.image === path,
  ) || currentConfig.games.fm.rounds.some(
    (round) => round.audioUrl === path || round.revealAudioUrl === path || round.coverUrl === path,
  ) || currentConfig.sound.ambienceUrl === path
    || Object.values(currentConfig.intros.gameIntros).some((cards) => cards.some((card) => card.image === path))
}

function ensureDirectories() {
  mkdirSync(backupDirectory, { recursive: true, mode: 0o700 })
  mkdirSync(getUploadedMediaDirectory('most-wanted'), { recursive: true, mode: 0o700 })
  mkdirSync(getUploadedMediaDirectory('vice-price'), { recursive: true, mode: 0o700 })
  mkdirSync(getUploadedMediaDirectory('vice-fm'), { recursive: true, mode: 0o700 })
  mkdirSync(getUploadedMediaDirectory('intros'), { recursive: true, mode: 0o700 })
}

function validateTimedGame(
  value: unknown,
  path: string,
  errors: string[],
  transition = false,
  scoringFields: string[] = ['base', 'speedBonus'],
) {
  if (!isRecord(value)) {
    errors.push(`${path} doit être un objet.`)
    return
  }
  validateText(value.name, `${path}.name`, 1, 40, errors)
  validateInteger(value.durationMs, `${path}.durationMs`, 3_000, 300_000, errors)
  if (transition) validateInteger(value.transitionMs, `${path}.transitionMs`, 0, 15_000, errors)
  const scoring = isRecord(value.scoring) ? value.scoring : null
  if (!scoring) {
    errors.push(`${path}.scoring doit être un objet.`)
    return
  }
  for (const field of scoringFields) {
    validateInteger(scoring[field], `${path}.scoring.${field}`, 0, 10_000, errors)
  }
}

function validateRoundList(
  game: unknown,
  field: string,
  path: string,
  errors: string[],
  validator: (round: unknown, path: string, errors: string[]) => void,
) {
  const value = isRecord(game) ? game[field] : null
  if (!Array.isArray(value) || value.length < 1) {
    errors.push(`${path} doit contenir au moins une manche.`)
    return
  }
  value.forEach((round, index) => validator(round, `${path}[${index}]`, errors))
}

function validateAnswerItem(value: unknown, path: string, errors: string[]) {
  if (!isRecord(value)) {
    errors.push(`${path} doit être un objet.`)
    return
  }
  validateText(value.id, `${path}.id`, 1, 80, errors)
  if ('publicId' in value) validateText(value.publicId, `${path}.publicId`, 1, 100, errors)
  const canonical = typeof value.answer === 'string'
    ? value.answer
    : typeof value.title === 'string' ? value.title : null
  validateText(canonical, `${path}.answer`, 1, 200, errors)
  if (!Array.isArray(value.acceptedAnswers) || value.acceptedAnswers.length < 1) {
    errors.push(`${path}.acceptedAnswers doit contenir au moins une réponse.`)
  } else {
    value.acceptedAnswers.forEach((answer, index) => {
      validateText(answer, `${path}.acceptedAnswers[${index}]`, 1, 200, errors)
    })
  }
}

function validateMediaPath(value: unknown, path: string, directory: string, errors: string[]) {
  if (typeof value !== 'string' || !new RegExp(`^/${directory}/[\\w.-]+$`).test(value)) {
    errors.push(`${path} doit pointer vers /${directory}/.`)
    return
  }
  const relativePath = value.slice(1)
  const bundledFile = join(__dirname, '..', 'public', relativePath)
  const uploadedFile = join(uploadedMediaDirectory, relativePath)
  if (!existsSync(bundledFile) && !existsSync(uploadedFile)) {
    errors.push(`${path} pointe vers un fichier introuvable.`)
  }
}

function validateUniqueIds(value: unknown, path: string, errors: string[]) {
  if (!Array.isArray(value)) return
  const ids = value
    .filter(isRecord)
    .map((item) => item.id)
    .filter((id): id is string => typeof id === 'string')
  if (new Set(ids).size !== ids.length) errors.push(`${path} contient des identifiants en double.`)
}

function validateUniquePublicIds(value: unknown, path: string, errors: string[]) {
  if (!Array.isArray(value)) return
  const ids = value
    .filter(isRecord)
    .map((item) => item.publicId)
    .filter((id): id is string => typeof id === 'string')
  if (new Set(ids).size !== ids.length) errors.push(`${path} contient des identifiants publics en double.`)
}

// A beat may be empty (the line is hidden), at most 40 characters.
function validateBeat(value: unknown, path: string, errors: string[]) {
  if (typeof value !== 'string' || value.length > 40) {
    errors.push(`${path} doit contenir entre 0 et 40 caractères.`)
  }
}

function validateUnitNumber(value: unknown, path: string, errors: string[]) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    errors.push(`${path} doit être un nombre entre 0 et 1.`)
  }
}

function validateInteger(
  value: unknown,
  path: string,
  minimum: number,
  maximum: number,
  errors: string[],
) {
  if (!Number.isInteger(value) || Number(value) < minimum || Number(value) > maximum) {
    errors.push(`${path} doit être un entier entre ${minimum} et ${maximum}.`)
  }
}

function validateText(
  value: unknown,
  path: string,
  minimum: number,
  maximum: number,
  errors: string[],
) {
  if (typeof value !== 'string' || value.trim().length < minimum || value.length > maximum) {
    errors.push(`${path} doit contenir entre ${minimum} et ${maximum} caractères.`)
  }
}

function isRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}
