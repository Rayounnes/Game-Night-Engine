export const AVATARS = [
  { id: 'sunset', label: 'Sunset' },
  { id: 'flamingo', label: 'Flamingo' },
  { id: 'palm', label: 'Palm' },
  { id: 'shark', label: 'Shark' },
  { id: 'sports-car', label: 'Sports car' },
  { id: 'cocktail', label: 'Cocktail' },
  { id: 'radio', label: 'Radio' },
  { id: 'diamond', label: 'Diamond' },
] as const

// Players the room accepts. It was 8; the night has 10.
export const MAX_ROOM_PLAYERS = 10

export type AvatarId = (typeof AVATARS)[number]['id']
export type TeamId = 'pink' | 'cyan' | null
export type ShowView = 'lobby' | 'teams' | 'game'
export type BuzzerStatus = 'idle' | 'open' | 'buzzed' | 'correct'
export type BuzzerContext = 'free' | 'emoji' | null
export type QuizStatus = 'idle' | 'transition' | 'question' | 'reveal' | 'leaderboard' | 'teams'
export type EmojiGangStatus = 'idle' | 'transition' | 'clue' | 'reveal' | 'scoreboard'
export type EmojiGangTopicId = 'films' | 'places' | 'people' | 'songs' | 'memes'
export type StreetScrambleStatus =
  | 'idle'
  | 'transition'
  | 'round'
  | 'buzzed'
  | 'reveal'
  | 'scoreboard'
export type VicePriceStatus =
  | 'idle'
  | 'transition'
  | 'round'
  | 'reveal'
  | 'scoreboard'
export type MostWantedStatus =
  | 'idle'
  | 'transition'
  | 'round'
  | 'buzzed'
  | 'reveal'
  | 'scoreboard'
export type TheHeistStatus =
  | 'idle'
  | 'transition'
  | 'setup'
  | 'turn'
  | 'summary'
  | 'scoreboard'
export type TheSwitchStatus =
  | 'idle'
  | 'transition'
  | 'setup'
  | 'bluff'
  | 'decision'
  | 'result'
  | 'scoreboard'
export type SafeCrackerStatus =
  | 'idle'
  | 'transition'
  | 'round'
  | 'reveal'
  | 'scoreboard'
export type DyePackStatus =
  | 'idle'
  | 'transition'
  | 'ready'
  | 'live'
  | 'boom'
  | 'scoreboard'
export type AlibiStatus =
  | 'idle'
  | 'transition'
  | 'setup'
  | 'prep'
  | 'question'
  | 'compare'
  | 'verdict'
  | 'summary'
  | 'scoreboard'
export type BuyInStatus = 'idle' | 'betting' | 'sealed' | 'pending' | 'payout'
export type SwitchChoice = 'keep' | 'switch'
export type SwitchBagContent = 'money' | 'empty'
export type ViceFmStatus =
  | 'idle'
  | 'transition'
  | 'round'
  | 'buzzed'
  | 'reveal'
  | 'scoreboard'
export type BarOuPasBarStatus = 'idle' | 'transition' | 'round' | 'reveal' | 'scoreboard'
export type FocusStatus = 'idle' | 'transition' | 'round' | 'buzzed' | 'reveal' | 'scoreboard'
export const VICE_PRICE_ICONS = [
  'coffee',
  'headphones',
  'gamepad',
  'watch',
  'ship-wheel',
  'car',
] as const

export type VicePriceIconId = (typeof VICE_PRICE_ICONS)[number]

export type Player = {
  id: string
  nickname: string
  avatar: AvatarId
  connected: boolean
  team: TeamId
  quizScore: number
  teamScore: number
}

export type BuzzerState = {
  status: BuzzerStatus
  context: BuzzerContext
  runId: string | null
  buzzedPlayerId: string | null
  winnerPlayerId: string | null
  lockedPlayerIds: string[]
  points: number
  pointsAwarded: number
}

export type PublicQuizQuestion = {
  id: string
  prompt: string
  options: string[]
}

export type QuizState = {
  status: QuizStatus
  runId: string | null
  questionIndex: number
  totalQuestions: number
  question: PublicQuizQuestion | null
  startedAt: number | null
  durationMs: number
  correctIndex: number | null
  answerCount: number
  optionCounts: number[]
  ranking: string[]
}

export type PublicEmojiGangClue = {
  id: string
  emojis: string
}

export type EmojiGangResult = {
  playerId: string
  points: number
}

export type EmojiGangState = {
  status: EmojiGangStatus
  runId: string | null
  topic: EmojiGangTopicId
  topicLabel: string
  itemLabel: string
  itemsLabel: string
  prompt: string
  placeholder: string
  instruction: string
  tvPrompt: string
  nextGame: string
  playedTopics: EmojiGangTopicId[]
  clueIndex: number
  totalClues: number
  clue: PublicEmojiGangClue | null
  startedAt: number | null
  durationMs: number
  awardPoints: number
  deductPoints: number
  answerCount: number
  revealedAnswer: string | null
  results: EmojiGangResult[]
}

export type StreetScrambleRound = {
  id: string
  scrambled: string
}

export type StreetScrambleState = {
  status: StreetScrambleStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  round: StreetScrambleRound | null
  startedAt: number | null
  durationMs: number
  totalDurationMs: number
  remainingMs: number
  buzzedPlayerId: string | null
  lockedPlayerIds: string[]
  correctPlayerId: string | null
  // Only the host console ever receives the word before the reveal.
  expectedAnswer: string | null
  revealedAnswer: string | null
  pointsAwarded: number
}

export type PublicVicePriceRound = {
  id: string
  name: string
  detail: string
  image: string | null
  icon: VicePriceIconId
}

export type VicePriceResult = {
  playerId: string
  submitted: boolean
  guessCents: number
  differenceCents: number
  over: boolean
  rank: number | null
  points: number
}

export type VicePriceState = {
  status: VicePriceStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  round: PublicVicePriceRound | null
  startedAt: number | null
  durationMs: number
  answerCount: number
  revealedPriceCents: number | null
  results: VicePriceResult[]
}

export type MostWantedRound = {
  id: string
  alteredImage: string
}

export type MostWantedResult = {
  playerId: string
  points: number
}

export type MostWantedState = {
  status: MostWantedStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  round: MostWantedRound | null
  startedAt: number | null
  durationMs: number
  answerCount: number
  revealedAnswer: string | null
  revealedImage: string | null
  results: MostWantedResult[]
  buzzedPlayerId: string | null
  lockedPlayerIds: string[]
  correctPlayerId: string | null
  remainingMs: number
  pointsAwarded: number
  // Host console only; null on the TV and phones.
  expectedAnswer: string | null
}

export type TheHeistState = {
  status: TheHeistStatus
  runId: string | null
  completed: boolean
  nextGame: string
  turnIndex: number
  totalTurns: number
  currentTeam: Exclude<TeamId, null>
  clueGiverId: string | null
  startedAt: number | null
  durationMs: number
  wordIndex: number
  wordsPerTurn: number
  // Points a found word is worth (shown as money).
  pointsPerWord: number
  secretWord: string | null
  // One entry per finished word: 'correct' = found by a crew, 'passed' = lost.
  wordOutcomes: Array<'correct' | 'passed'>
  correctCount: number
  passedCount: number
  // Mot de passe. One "turn" is one secret word; totalTurns = 2 x wordsPerCrew.
  wordsPerCrew: number
  // Crew that owns the current word. Crews alternate words.
  startingTeam: Exclude<TeamId, null>
  // Guide (clueGiverId) and guesser: one duo of one crew for the whole word.
  guesserId: string | null
  // 0 on the first try; +1 for each extra clue; the word stays with the same duo.
  attemptIndex: number
  // Points for a find on clue 1, 2, 3... Past the last, the word is lost.
  attemptValues: number[]
  // What a find is worth right now (0 once the word is lost).
  currentValue: number
  // Host tapped "indice donné": the guesser must answer now.
  clueGiven: boolean
  // Tries on the current word, in order.
  wordAttempts: Array<{ team: Exclude<TeamId, null>; outcome: 'correct' | 'wrong' | 'foul'; value: number }>
  // Set in 'summary': how the word ended, who won it, and the word shown to all.
  wordResult: 'found' | 'lost' | null
  wordWinner: Exclude<TeamId, null> | null
  revealedWord: string | null
  // Words found per crew so far.
  found: Record<Exclude<TeamId, null>, number>
}

export type TheSwitchState = {
  status: TheSwitchStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  insiderId: string | null
  deciderId: string | null
  startedAt: number | null
  durationMs: number
  // Points the full bag is worth (shown as money).
  bagPoints: number
  choice: SwitchChoice | null
  insiderBag: SwitchBagContent | null
  moneyHolderId: string | null
  winnerTeam: Exclude<TeamId, null> | null
  pointsAwarded: number
}

export type CrewId = Exclude<TeamId, null>

export type SafeCrewState = {
  hasPlayers: boolean
  open: boolean
  openedAfterMs: number | null
  wrongAttempts: number
  lockedAt: number | null
  points: number
}

export type SafeRevealClue = {
  text: string
  holders: string[]
}

export type SafeRevealCrew = {
  code: string
  clues: SafeRevealClue[]
}

export type SafeCrackerState = {
  status: SafeCrackerStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  startedAt: number | null
  durationMs: number
  lockoutMs: number
  // Current round: 'code' (digits) or 'word' (letters), and how many characters to type.

  kind: 'code' | 'word'
  answerLength: number
  crews: Record<CrewId, SafeCrewState>
  reveal: Record<CrewId, SafeRevealCrew> | null
  hostCodes: Record<CrewId, string> | null
}

export type DyePackState = {
  status: DyePackStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  theme: string | null
  holderId: string | null
  holderTeam: CrewId | null
  startedAt: number | null
  durationMs: number
  passCount: number
  boomTeam: CrewId | null
  penalty: number
}

export type AlibiAnswer = {
  playerId: string
  text: string | null
}

export type AlibiTurnResult = {
  question: string
  matched: boolean
}

export type AlibiState = {
  status: AlibiStatus
  runId: string | null
  completed: boolean
  nextGame: string
  turnIndex: number
  totalTurns: number
  team: CrewId | null
  suspectIds: string[]
  scenario: string | null
  questionIndex: number
  totalQuestions: number
  question: string | null
  startedAt: number | null
  durationMs: number
  answeredIds: string[]
  answers: AlibiAnswer[] | null
  matched: boolean | null
  matchPoints: number
  turnResults: AlibiTurnResult[]
  turnPoints: number
}

export type BuyInPayoutCrew = {
  gain: number
  bet: number
  delta: number
}

export type BuyInState = {
  status: BuyInStatus
  runId: string | null
  completed: boolean
  target: string
  startedAt: number | null
  durationMs: number
  step: number
  maxBet: number
  bankerIds: Record<CrewId, string | null>
  caps: Record<CrewId, number>
  sealed: Record<CrewId, boolean>
  payout: { pink: BuyInPayoutCrew; cyan: BuyInPayoutCrew; winner: CrewId | 'tie' } | null
}

export type PublicViceFmRound = {
  id: string
  audioUrl: string | null
  multiplier: 1 | 2
}

export type ViceFmResult = {
  playerId: string
  points: number
}

// The TV's song. positionMs is where it was at setAt (server time); while playing it moves on from there.
export type ViceFmPlayback = {
  playing: boolean
  positionMs: number
  setAt: number
  volume: number
}

export type ViceFmState = {
  status: ViceFmStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  round: PublicViceFmRound | null
  startedAt: number | null
  durationMs: number
  answerCount: number
  revealedTitle: string | null
  revealedArtist: string | null
  revealAudioUrl: string | null
  // Null until the reveal, like the title and artist.
  cover: string | null
  // Sent from the start of the round. Null: the Vice City look.
  palette: { primary: string; secondary: string; text: string } | null
  results: ViceFmResult[]
  playback: ViceFmPlayback
  buzzedPlayerId: string | null
  lockedPlayerIds: string[]
  correctPlayerId: string | null
  pointsAwarded: number
  // Host console only: title and artist while the song plays.
  expectedAnswer: string | null
}

export type BarChoice = 'bar' | 'pas-bar'

export type PublicBarRound = {
  id: string
  line: string
}

export type BarResult = {
  playerId: string
  choice: BarChoice | null
  points: number
}

export type BarOuPasBarState = {
  status: BarOuPasBarStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  round: PublicBarRound | null
  startedAt: number | null
  durationMs: number
  answerCount: number
  choiceCounts: { bar: number; pasBar: number }
  revealedVerdict: BarChoice | null
  revealedSource: string | null
  results: BarResult[]
}

export type PublicFocusRound = {
  id: string
  image: string
}

export type FocusState = {
  status: FocusStatus
  runId: string | null
  completed: boolean
  nextGame: string
  roundIndex: number
  totalRounds: number
  round: PublicFocusRound | null
  startedAt: number | null
  durationMs: number
  totalDurationMs: number
  remainingMs: number
  maxBlurPx: number
  buzzedPlayerId: string | null
  lockedPlayerIds: string[]
  correctPlayerId: string | null
  expectedAnswer: string | null
  revealedAnswer: string | null
  pointsAwarded: number
}

export type SegmentId =
  | 'quiz'
  | 'emoji-films'
  | 'street'
  | 'emoji-places'
  | 'price'
  | 'bar'
  | 'emoji-people'
  | 'wanted'
  | 'focus'
  | 'emoji-songs'
  | 'buyin'
  | 'heist'
  | 'safe'
  | 'dye'
  | 'alibi'
  | 'switch'
  | 'fm'

// The end of the night: dark ledger and night in numbers, editable in the admin.
export type EndingSettings = {
  darkLedger: boolean
  darkFrom: SegmentId
  nightInNumbers: boolean
}

// The six words of the heist theme, editable in the admin.
export type LabelSettings = {
  dark: string
  crew: string
  ledger: string
  fund: string
  take: string
  topCrew: string
}

export type SoundSettings = {
  enabled: boolean
  volume: number
  tickFrom: number
  ambienceUrl: string | null
  ambienceVolume: number
}

// Live TV sound, changed by the host. Starts from the sound settings of the show.
export type LiveSoundState = {
  muted: boolean
  volume: number
}

export type MolesSettings = {
  enabled: boolean
  contractPoints: number
  bonusPoints: number
  blackoutSeconds: number
  accusationBefore: SegmentId
  voteAfter: SegmentId[]
  voteSeconds: number
  accusationPoints: number
  missionPoints: number
  missionGoal: number
}

export type CrowdBetsSettings = {
  enabled: boolean
  stakePoints: number
}

export type RaidsSettings = {
  enabled: boolean
  count: number
  finePoints: number
  tapSeconds: number
}

export type LoadingSettings = {
  enabled: boolean
  tips: string[]
}

export type SideJobsSettings = {
  enabled: boolean
  points: number
}

export type PublicShowSettings = {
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
  buzzer: { points: number }
  labels: LabelSettings
  ending: EndingSettings
  moles: MolesSettings
  crowdBets: CrowdBetsSettings
  loading: LoadingSettings
  raids: RaidsSettings
  sideJobs: SideJobsSettings
  intros: IntroSettings
  beats: Record<
    'quiz' | 'emoji' | 'street' | 'price' | 'bar' | 'wanted' | 'focus' | 'heist' | 'safe' | 'dye' | 'alibi' | 'buyin' | 'switch' | 'fm',
    string
  >
  emojiTopicBeats: Record<'films' | 'places' | 'people' | 'songs' | 'memes', string>
  sound: SoundSettings
  sequence: SegmentId[]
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
  // Segments of the show order that play as mini events (no intro, no scoreboard).
  miniSegments: SegmentId[]
  emojiTopicNames: {
    films: string
    places: string
    people: string
    songs: string
    memes: string
  }
}

export type ShowFlowState = {
  currentIndex: number
  currentSegment: SegmentId
  // True once the last segment is done. The show then moves to the finale.
  finished: boolean
}

// Every step the final verdict can have, in order. A finale runs the ones that are switched on
// (see `steps` in the state). Adding a step: add its id here, a handler in the server, a screen on
// the TV and a label on the host console.
export const FINALE_STEPS = ['ready', 'numbers', 'accusePink', 'molePink', 'accuseCyan', 'moleCyan', 'bill', 'sideJobs', 'take', 'winner'] as const
export type FinaleStep = (typeof FINALE_STEPS)[number]

// How the take count-up runs: both crews climb at the same speed and the smaller one stops first.
export const TAKE_COUNT_MS = 4_000

export type NightTileKind = 'time' | 'money' | 'points' | 'count' | 'duel' | 'crewTime'

// One number of the night. `value` depends on `kind`: milliseconds, points of money, quiz points,
// a count, a duel number (1 based) or milliseconds for a crew.
export type NightTile = {
  id: string
  label: string
  who: string
  kind: NightTileKind
  value: number
  detail: string | null
}

// What a mole reveal shows. Built by the server at the step that shows it, never before.
export type MoleReveal = {
  playerId: string
  nickname: string
  avatar: AvatarId
  // The crew the mole hid in, and the crew they really worked for.
  hidIn: CrewId
  realCrew: CrewId
  contracts: Array<{ title: string; done: boolean }>
  blackoutUsed: boolean
  // Points the mole moved from the crew they hid in to their real crew (bonus included).
  moved: number
  bonus: boolean
  verdict: AccusationVerdict
  title: 'ghost' | 'burned'
  // How many crewmates named the mole at each suspicion vote, in order.
  votes: number[]
  mission: { text: string; goal: number; progress: number; done: boolean; points: number } | null
}

export type AccusationVerdict = 'right' | 'wrong' | 'none'

// Beat one of a reveal: who a crew accused. Shown before the truth.
export type AccusationReveal = {
  team: CrewId
  accused: { playerId: string; nickname: string; avatar: AvatarId } | null
}

// For each crew: what its mole cost it and what its own agent brought back from the rival crew.
// Signed lines per crew; a line with nothing is zero and the screen leaves it out.
export type MoleBill = Record<CrewId, { contracts: number; accusation: number; mission: number; net: number }>

export type FinaleState = {
  status: 'idle' | FinaleStep
  steps: FinaleStep[]
  moleReveals: MoleReveal[]
  accusations: AccusationReveal[]
  bill: MoleBill | null
  winnerTeam: CrewId | 'tie' | null
  // Tiles shown so far. The host console gets every tile as soon as the finale starts.
  numbers: NightTile[]
  // Server time when the count-up of the take started.
  takeStartedAt: number | null
  // Every side job dealt, shown at the sideJobs step. Empty until that step, and when none was dealt.
  sideJobs: SideJobReveal[]
}

// While the ledger is dark, `teamScore` of each player is relative to the moment it went dark,
// so no crew total can be computed from the state. The host state keeps the real values.
export type LedgerState = {
  dark: boolean
}

export type MoleJobView = {
  id: string
  title: string
  text: string
  goal: number
  progress: number
  done: boolean
  locked?: boolean
}

export type BlackoutCard = 'ready' | 'armed' | 'used' | 'locked'

export type DossierCover = 'burned' | 'holds' | 'wrongly-accused' | 'clear'

// Which kind of between-games step is due or on, and where it stands.
export type StepKind = 'vote' | 'accusation'
export type StepPhase = 'due' | 'evidence' | 'vote' | 'sealed' | 'on' | 'result'
// A raid is a step too: due (host only), on, result. Its public fields are the same as a vote's.
export type RaidResultView = {
  caughtId: string
  fastestId: string | null
  fine: number
  // False when the caught player never touched.
  touched: boolean
}

export type StepState = {
  kind: StepKind | 'raid'
  // Only in the result phase of a raid.
  raid?: RaidResultView
  phase: StepPhase
  // True evidence sentences per crew. Null until the step shows them.
  evidence: Record<CrewId, string[]> | null
  startedAt: number | null
  durationMs: number
  // Counts only: players of each crew who sealed a ballot, out of the connected ones.
  voted: Record<CrewId, { count: number; of: number }>
}

// What a player's phone knows about its own ballot.
export type BallotState = { kind: StepKind; sealed: boolean }
export type BallotResult = { ok: true } | { ok: false; error: string }

// What one player's phone gets about their own role. Loyal players and moles get the same event.
export type Dossier =
  | {
      role: 'loyal'
      crew: CrewId
      cover?: DossierCover
      mission?: MoleJobView | null
      missionPoints?: number
      sideJob?: MoleJobView | null
      sideJobPoints?: number
    }
  | {
      role: 'mole'
      crew: CrewId
      realCrew: CrewId
      jobs: MoleJobView[]
      blackout: BlackoutCard
      contractPoints: number
      bonusPoints: number
      blackoutSeconds: number
      cover?: DossierCover
      locked?: boolean
      mission?: MoleJobView | null
      missionPoints?: number
    }

export type MoleHostEntry = {
  playerId: string
  nickname: string
  hidIn: CrewId
  realCrew: CrewId
  jobs: Array<MoleJobView & { evidence: string | null }>
  blackout: BlackoutCard
  blackoutEvidence: string | null
  cover: DossierCover | null
  locked: boolean
  votesReceived: number[]
  mission: MoleJobView | null
}

// Host role only: the ballots, the accusations and the missions.
export type MoleReport = {
  rounds: Array<{ kind: StepKind; ballots: Array<{ from: string; to: string }> }>
  accusations: Record<CrewId, { accused: string | null; verdict: AccusationVerdict }> | null
  missions: Array<{ owner: string; text: string; progress: number; goal: number; done: boolean }>
}

// Host role only: every side job dealt, with its owner and progress. Hidden until the host holds.
export type SideJobHostEntry = {
  playerId: string
  nickname: string
  crew: CrewId
  job: MoleJobView
}

// The finale step that shows every side job: the player, the title, done or not, and what the done
// ones brought their crew. `moved` is what moved, never a total (the dark ledger rule).
export type SideJobReveal = {
  playerId: string
  nickname: string
  avatar: AvatarId
  crew: CrewId
  title: string
  done: boolean
  moved: number
}

// `inPlay` and `reason` are public. `detail` exists only in the host role's state.
export type MolesState = {
  inPlay: boolean
  reason: string | null
  detail: MoleHostEntry[] | null
  report: MoleReport | null
}

// The one mole fact the TV learns early: a crew lost seconds on this round.
export type BlackoutHit = {
  team: CrewId
  seconds: number
  segment: SegmentId
  roundIndex: number
}

export type ArmBlackoutResult =
  | { ok: true }
  | { ok: false; error: string }

// The crowd bet on a duel. While it is open the public state carries counts only: who bet what stays on
// the server until the result.
export type CrowdBetKind = 'switch' | 'alibi'
export type CrowdBetChoice = 'insider' | 'decider' | 'holds' | 'falls'
export type CrowdBetResultView = {
  truth: CrowdBetChoice
  picks: Array<{ playerId: string; choice: CrowdBetChoice }>
  // What the bets moved for each crew. Never a total.
  delta: Record<CrewId, number>
}
export type CrowdBetState = {
  kind: CrowdBetKind | null
  phase: 'idle' | 'open' | 'closed' | 'result'
  startedAt: number | null
  durationMs: number
  stake: number
  placed: number
  of: number
  result: CrowdBetResultView | null
}
// What one phone knows about its own bet card.
export type CrowdBetCard = { kind: CrowdBetKind; picked: CrowdBetChoice | null }
export type CrowdBetPlaceResult =
  | { ok: true; choice: CrowdBetChoice }
  | { ok: false; error: string }

// The loading screen of a gap between two games. The tip is picked by the server when the gap starts.
export type LoadingState = { active: boolean; tip: string | null }

// Side jobs: host role only, like the moles. `detail` exists only in the host role's state, and only
// once the crews are formed.
export type SideJobsState = {
  detail: SideJobHostEntry[] | null
}

// What one phone knows about its own touch during a raid.
export type RaidCard = { touched: boolean }
export type RaidTapResult = { ok: true } | { ok: false; error: string }

// Short story cards the host plays on the TV before a chapter or a game.
export type IntroCardKind = 'title' | 'story' | 'rule'
export type IntroCard = { kind: IntroCardKind; title: string; line: string; icon?: string; image?: string }
export type IntroChapter = { id: string; name: string; games: string[] }
export type IntroSettings = {
  chapters: IntroChapter[]
  chapterIntros: Record<string, IntroCard[]>
  gameIntros: Record<string, IntroCard[]>
}
export type IntroState = {
  kind: 'chapter' | 'game'
  key: string
  cardIndex: number
  totalCards: number
  cards: IntroCard[]
}

export type TestSegmentId = SegmentId | 'finale'

// Every buzz of the current question, fastest first. Host console only.
export type BuzzOrderEntry = { playerId: string; team: CrewId | null; at: number }

export type RoomState = {
  roomCode: string
  roomOpen: boolean
  showView: ShowView
  guestUrl: string
  settings: PublicShowSettings
  showFlow: ShowFlowState
  players: Player[]
  buzzer: BuzzerState
  buzzOrder: BuzzOrderEntry[]
  quiz: QuizState
  emojiGang: EmojiGangState
  streetScramble: StreetScrambleState
  vicePrice: VicePriceState
  barOuPasBar: BarOuPasBarState
  mostWanted: MostWantedState
  focus: FocusState
  theHeist: TheHeistState
  safeCracker: SafeCrackerState
  dyePack: DyePackState
  alibi: AlibiState
  buyIn: BuyInState
  theSwitch: TheSwitchState
  viceFm: ViceFmState
  finale: FinaleState
  moles: MolesState
  sideJobs: SideJobsState
  step: StepState | null
  leaders: { open: boolean; pink: string | null; cyan: string | null }
  crowdBet: CrowdBetState
  loading: LoadingState
  intro: IntroState | null
  blackout: BlackoutHit | null
  ledger: LedgerState
  sound: LiveSoundState
  updatedAt: number
  serverNow: number
}

export type JoinRequest = {
  roomCode: string
  nickname: string
  avatar: AvatarId
  playerId?: string
  resumeToken?: string
}

export type CurrentAnswer = {
  questionId: string
  optionIndex: number
}

export type CurrentEmojiAnswer = {
  clueId: string
  answer: string
}

export type CurrentVicePriceGuess = {
  roundId: string
  guess: string
}

export type CurrentMostWantedAnswer = {
  roundId: string
  answer: string
}

export type CurrentBarVote = {
  roundId: string
  choice: BarChoice
}

export type CurrentViceFmAnswer = {
  roundId: string
  answer: string
}

export type JoinResult =
  | {
      ok: true
      playerId: string
      resumeToken: string
      currentAnswer: CurrentAnswer | null
      currentEmojiAnswer: CurrentEmojiAnswer | null
      currentVicePriceGuess: CurrentVicePriceGuess | null
      currentBarVote: CurrentBarVote | null
      currentMostWantedAnswer: CurrentMostWantedAnswer | null
      currentHeistSecret: string | null
      currentSwitchBag: SwitchBagContent | null
      currentSafeClues: string[] | null
      currentBuyInBet: number | null
      currentViceFmAnswer: CurrentViceFmAnswer | null
      currentDossier: Dossier | null
      currentBallot: BallotState | null
      currentCrowdBet: CrowdBetCard | null
      currentRaid: RaidCard | null
      state: RoomState
    }
  | { ok: false; error: string }

export type AnswerResult =
  | { ok: true; optionIndex: number }
  | { ok: false; error: string }

export type EmojiAnswerResult =
  | { ok: true; answer: string }
  | { ok: false; error: string }

export type VicePriceGuessResult =
  | { ok: true; guess: string }
  | { ok: false; error: string }

export type BarVoteResult =
  | { ok: true; choice: BarChoice }
  | { ok: false; error: string }

export type BuzzerBuzzResult =
  | { ok: true }
  | { ok: false; error: string }

export type FmBuzzResult =
  | { ok: true }
  | { ok: false; error: string }

export type FocusBuzzResult =
  | { ok: true }
  | { ok: false; error: string }

export type MostWantedAnswerResult =
  | { ok: true; answer: string }
  | { ok: false; error: string }

export type ViceFmAnswerResult =
  | { ok: true; answer: string }
  | { ok: false; error: string }

export type SwitchChoiceResult =
  | { ok: true; choice: SwitchChoice }
  | { ok: false; error: string }

export type SafeCodeResult =
  | { ok: true; opened: boolean }
  | { ok: false; error: string }

export type AlibiAnswerResult =
  | { ok: true; answer: string }
  | { ok: false; error: string }

export type BuyInBetResult =
  | { ok: true; amount: number }
  | { ok: false; error: string }
