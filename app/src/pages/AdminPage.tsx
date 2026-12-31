import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, History, Image as ImageIcon, Music, Pause, Play, Plus, RotateCcw, Save, Settings2, Trash2, Upload, X } from 'lucide-react'
import { io, type Socket } from 'socket.io-client'
import { isHostedOnline, returnToSignInWhenSignedOut, socketPathFor } from '../hostSocket'
import { formatMoney } from '../money'
import { VICE_PRICE_ICONS } from '../types'

const segmentLabels: Record<string, string> = {
  quiz: 'Vice Quiz',
  'emoji-films': 'Emoji Gang · Films',
  street: 'Street Scramble',
  'emoji-places': 'Emoji Gang · Lieux',
  price: 'Vice Price',
  bar: 'Bar ou pas Bar',
  'emoji-people': 'Emoji Gang · Personnes célèbres',
  wanted: 'Most Wanted',
  focus: 'Vice Focus',
  'emoji-songs': 'Emoji Gang · Chansons',
  heist: 'The Heist',
  safe: 'Safe Cracker',
  dye: 'Dye Pack',
  alibi: 'The Alibi',
  buyin: 'The Buy-In',
  switch: 'The Switch',
  fm: 'Vice FM',
}

type NumberRuleField = {
  kind?: 'number'
  label: string
  path: string[]
  unit: string
  min: number
  max: number
  factor?: number
  step?: number
}
type SwitchRuleField = {
  kind: 'switch'
  label: string
  path: string[]
}
type RuleField = NumberRuleField | SwitchRuleField

const seconds = (label: string, path: string[], min: number, max: number): NumberRuleField => (
  { label, path, unit: 'sec', min, max, factor: 1000 }
)
// Quiz scoring stays in points: the quiz ranks single players before crews exist.
const quizPoints = (label: string, path: string[], max = 10000): NumberRuleField => (
  { label, path, unit: 'pts', min: 0, max }
)
// Crew amounts are stored in points and typed in thousands of dollars: 50 means $50K, stored as 500.
const money = (label: string, path: string[], max = 10000): NumberRuleField => (
  { label, path, unit: 'K$', min: 0, max, factor: 10, step: 0.5 }
)
const count = (label: string, path: string[], min: number, max: number, unit = ''): NumberRuleField => (
  { label, path, unit, min, max }
)
const toggle = (label: string, path: string[]): SwitchRuleField => ({ kind: 'switch', label, path })
// Games that can play as a short mini event between two bigger games.
const miniFields: RuleField[] = [toggle('Mini-événement', ['mini']), count('Manches en mini', ['miniRounds'], 1, 20)]
const miniGameKeys = ['emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'safe', 'dye', 'fm']
const gameKeyForSegment = (segment: string) => segment.startsWith('emoji-') ? 'emoji' : segment
const answerTime = seconds('Temps de réponse', ['durationMs'], 3, 300)
const transitionTime = seconds('Transition', ['transitionMs'], 0, 15)
const baseScoring = [money('Gain de base', ['scoring', 'base']), money('Bonus de vitesse', ['scoring', 'speedBonus'])]
const quizScoring = [quizPoints('Points de base', ['scoring', 'base']), quizPoints('Bonus de vitesse', ['scoring', 'speedBonus'])]

const ruleCards: Array<{ key: string; fields: RuleField[] }> = [
  { key: 'quiz', fields: [answerTime, ...quizScoring] },
  { key: 'emoji', fields: [answerTime, transitionTime, money('Bonne réponse', ['scoring', 'award']), money('Mauvaise réponse', ['scoring', 'deduct']), ...miniFields] },
  { key: 'street', fields: [answerTime, transitionTime, ...baseScoring, ...miniFields] },
  { key: 'price', fields: [answerTime, transitionTime, money('Prix exact', ['scoring', 'exact']), money('Meilleur prix', ['scoring', 'first']), money('Deuxième prix', ['scoring', 'second']), ...miniFields] },
  { key: 'bar', fields: [answerTime, transitionTime, ...baseScoring, ...miniFields] },
  { key: 'wanted', fields: [answerTime, transitionTime, ...baseScoring, ...miniFields] },
  { key: 'focus', fields: [answerTime, transitionTime, ...baseScoring, count('Flou maximum', ['maxBlurPx'], 5, 100, 'px'), ...miniFields] },
  { key: 'buyin', fields: [seconds('Temps pour miser', ['durationMs'], 5, 120), money('Pas de la mise', ['step'], 10000), money('Mise maximale', ['maxBet'], 100000)] },
  { key: 'heist', fields: [answerTime, transitionTime, money('Gain par mot', ['pointsPerWord']), count('Manches', ['turns'], 2, 20), count('Mots par manche', ['wordsPerTurn'], 1, 50)] },
  { key: 'safe', fields: [seconds('Temps par coffre', ['durationMs'], 10, 300), transitionTime, seconds('Blocage après un faux code', ['lockoutMs'], 0, 60), money('Premier crew', ['scoring', 'first']), money('Deuxième crew', ['scoring', 'second']), ...miniFields] },
  { key: 'dye', fields: [seconds('Durée de la manche', ['roundDurationMs'], 10, 300), transitionTime, money('Pénalité du crew', ['penalty']), ...miniFields] },
  { key: 'alibi', fields: [seconds('Préparation', ['prepDurationMs'], 5, 180), seconds('Temps pour répondre', ['answerDurationMs'], 5, 120), transitionTime, count('Tours', ['turns'], 1, 8), count('Questions par tour', ['questionsPerTurn'], 1, 6), money('Gain par version qui colle', ['matchPoints'])] },
  { key: 'switch', fields: [seconds('Temps de bluff', ['bluffDurationMs'], 5, 120), transitionTime, money('Gain par sac gagné', ['points'])] },
  { key: 'fm', fields: [answerTime, transitionTime, ...baseScoring, ...miniFields] },
]

const emojiTopicIds = ['films', 'places', 'people', 'songs'] as const

const priceIconLabels: Record<string, string> = {
  coffee: 'Café',
  headphones: 'Casque audio',
  gamepad: 'Console',
  watch: 'Montre',
  'ship-wheel': 'Jet-ski',
  car: 'Voiture',
}

const adminSections = [
  { id: 'event', label: 'Soirée' },
  { id: 'order', label: 'Ordre' },
  { id: 'rules', label: 'Temps et argent' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'emoji', label: 'Emoji Gang' },
  { id: 'street', label: 'Street Scramble' },
  { id: 'price', label: 'Vice Price' },
  { id: 'bar', label: 'Bar ou pas Bar' },
  { id: 'wanted', label: 'Most Wanted' },
  { id: 'focus', label: 'Vice Focus' },
  { id: 'buyin', label: 'The Buy-In' },
  { id: 'heist', label: 'The Heist' },
  { id: 'safe', label: 'Safe Cracker' },
  { id: 'dye', label: 'Dye Pack' },
  { id: 'alibi', label: 'The Alibi' },
  { id: 'switch', label: 'The Switch' },
  { id: 'fm', label: 'Vice FM' },
  { id: 'media', label: 'Médias' },
  { id: 'history', label: 'Versions' },
  { id: 'advanced', label: 'Avancé' },
] as const

type AdminSectionId = (typeof adminSections)[number]['id']

const adminSectionGroups: { label: string; ids: AdminSectionId[] }[] = [
  { label: 'La soirée', ids: ['event', 'order', 'rules'] },
  { label: 'Les jeux', ids: ['quiz', 'emoji', 'street', 'price', 'bar', 'wanted', 'focus', 'buyin', 'heist', 'safe', 'dye', 'alibi', 'switch', 'fm'] },
  { label: 'Fichiers et versions', ids: ['media', 'history', 'advanced'] },
]
const adminSectionLabel = (id: AdminSectionId) => adminSections.find((section) => section.id === id)?.label ?? id
const eventKeys = new Set(['event', 'crews', 'ending', 'moles', 'raids', 'loading', 'crowdBets', 'sideJobs'])

// Maps a server error such as "games.quiz.rounds[3].question doit ..." to its section and a readable place.
function describeAdminError(error: string): { section: AdminSectionId | null; text: string } {
  const match = /^([a-zA-Z]+(?:\.[a-zA-Z0-9]+|\[\d+\])*)\s(.*)$/.exec(error)
  if (!match) return { section: null, text: error }
  const parts = match[1].split('.')
  let section: AdminSectionId | null = null
  if (parts[0] === 'games' && adminSections.some((item) => item.id === parts[1])) {
    section = parts[1] as AdminSectionId
    parts.splice(0, 2)
  } else if (parts[0] === 'sequence') section = 'order'
  else if (eventKeys.has(parts[0].replace(/\[\d+\]$/, ''))) section = 'event'
  else if (parts[0] === 'schemaVersion' || parts[0] === 'revision') section = 'advanced'
  else section = 'rules'
  const place = parts
    .map((part) => part.replace(/^rounds\[(\d+)\]$/, (_, n) => `manche ${Number(n) + 1}`).replace(/\[(\d+)\]/g, (_, n) => ` ${Number(n) + 1}`))
    .join(' › ')
  const prefix = [adminSectionLabel(section), place].filter(Boolean).join(' › ')
  return { section, text: `${prefix} : ${match[2]}` }
}

type AdminConfig = Record<string, any>
type AdminResult =
  | { ok: true; config: AdminConfig }
  | { ok: false; errors: string[] }
type AdminMedia = {
  mostWanted: string[]
  vicePrice: string[]
  viceFm: string[]
  viceFmCovers: string[]
  uploaded: string[]
}
type AdminMediaResult = { ok: true; media: AdminMedia } | { ok: false; errors: string[] }
type AdminBackup = { id: string; revision: number; savedAt: number }
type AdminHistoryResult = { ok: true; backups: AdminBackup[] } | { ok: false; errors: string[] }
type AdminRestoreResult =
  | { ok: true; config: AdminConfig; backups: AdminBackup[] }
  | { ok: false; errors: string[] }

export function AdminPage() {
  const socket = useMemo<Socket>(
    () => io({ autoConnect: false, auth: { role: 'admin' }, ...socketPathFor('admin') }),
    [],
  )
  const [connected, setConnected] = useState(false)
  const [config, setConfig] = useState<AdminConfig | null>(null)
  const [savedConfig, setSavedConfig] = useState<AdminConfig | null>(null)
  const [jsonText, setJsonText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [savedFlash, setSavedFlash] = useState('')
  const saveRef = useRef<() => void>(() => {})
  const dirtyRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const [media, setMedia] = useState<AdminMedia>({
    mostWanted: [],
    vicePrice: [],
    viceFm: [],
    viceFmCovers: [],
    uploaded: [],
  })
  const [backups, setBackups] = useState<AdminBackup[]>([])
  const [uploading, setUploading] = useState(false)
  const [clipNames, setClipNames] = useState<Record<string, string>>({})
  const [pictureErrors, setPictureErrors] = useState<Record<string, string>>({})
  const [activeSection, setActiveSection] = useState<AdminSectionId>('event')

  useEffect(() => {
    const onConnect = () => {
      setConnected(true)
      socket.emit('admin:get-config', (result: AdminResult) => {
        if (result.ok) loadConfig(result.config)
        else setErrors(result.errors)
      })
      socket.emit('admin:get-media', (result: AdminMediaResult) => {
        if (result.ok) setMedia(result.media)
      })
      socket.emit('admin:get-history', (result: AdminHistoryResult) => {
        if (result.ok) setBackups(result.backups)
      })
    }
    const onDisconnect = () => setConnected(false)
    const onConfig = (nextConfig: AdminConfig) => loadConfig(nextConfig)
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('admin:config', onConfig)
    const stopWatching = returnToSignInWhenSignedOut(socket, 'admin')
    socket.connect()
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('admin:config', onConfig)
      stopWatching()
      socket.disconnect()
    }
  }, [socket])

  function loadConfig(nextConfig: AdminConfig) {
    const copy = structuredClone(nextConfig)
    setConfig(copy)
    setSavedConfig(structuredClone(copy))
    setJsonText(JSON.stringify(copy, null, 2))
    setErrors([])
  }

  function updateConfig(updater: (draft: AdminConfig) => void) {
    if (!config) return
    const draft = structuredClone(config)
    updater(draft)
    setConfig(draft)
    setJsonText(JSON.stringify(draft, null, 2))
    setErrors([])
    setNotice('')
  }

  function updateText(path: string[], value: string) {
    updateConfig((draft) => setAtPath(draft, path, value))
  }

  function updateNumber(path: string[], value: string, factor = 1) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    updateConfig((draft) => setAtPath(draft, path, Math.round(parsed * factor)))
  }

  // A 0 to 100 field stored as a fraction between 0 and 1.
  function updatePercent(path: string[], value: string) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    updateConfig((draft) => setAtPath(draft, path, Math.min(100, Math.max(0, Math.round(parsed))) / 100))
  }

  function moveSegment(index: number, offset: -1 | 1) {
    updateConfig((draft) => {
      const target = index + offset
      if (target < 0 || target >= draft.sequence.length) return
      if (draft.sequence[index] === 'quiz' || draft.sequence[target] === 'quiz') return
      const [segment] = draft.sequence.splice(index, 1)
      draft.sequence.splice(target, 0, segment)
    })
  }

  function removeSegment(index: number) {
    updateConfig((draft) => {
      const segment = draft.sequence[index]
      if (segment === 'quiz') return
      draft.sequence.splice(index, 1)
    })
  }

  function addSegment(segment: string) {
    updateConfig((draft) => {
      if (draft.sequence.includes(segment)) return
      // The Buy-In needs a game after it, so it never goes last.
      draft.sequence.splice(segment === 'buyin' ? Math.max(1, draft.sequence.length - 1) : draft.sequence.length, 0, segment)
    })
  }

  function addQuizQuestion() {
    updateConfig((draft) => {
      draft.games.quiz.questions.push({
        id: `question-${crypto.randomUUID()}`,
        prompt: 'Nouvelle question',
        options: ['Réponse A', 'Réponse B', 'Réponse C', 'Réponse D'],
        correctIndex: 0,
      })
    })
  }

  function duplicateQuizQuestion(index: number) {
    updateConfig((draft) => {
      const copy = structuredClone(draft.games.quiz.questions[index])
      copy.id = `question-${crypto.randomUUID()}`
      draft.games.quiz.questions.splice(index + 1, 0, copy)
    })
  }

  function removeQuizQuestion(index: number) {
    updateConfig((draft) => {
      if (draft.games.quiz.questions.length <= 1) return
      draft.games.quiz.questions.splice(index, 1)
    })
  }

  function moveQuizQuestion(index: number, offset: -1 | 1) {
    updateConfig((draft) => {
      const questions = draft.games.quiz.questions
      const target = index + offset
      if (target < 0 || target >= questions.length) return
      const [question] = questions.splice(index, 1)
      questions.splice(target, 0, question)
    })
  }

  function updateQuizQuestion(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.quiz.questions[index][field] = value
    })
  }

  function updateQuizOption(questionIndex: number, optionIndex: number, value: string) {
    updateConfig((draft) => {
      draft.games.quiz.questions[questionIndex].options[optionIndex] = value
    })
  }

  function addEmojiClue(topicId: string) {
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.emoji.topics[topicId].clues.push({
        id: `emoji-${id}`,
        publicId: `clue-${id}`,
        emojis: '❤️',
        answer: 'Nouvelle réponse',
        acceptedAnswers: ['nouvelle réponse'],
      })
    })
  }

  function duplicateEmojiClue(topicId: string, index: number) {
    updateConfig((draft) => {
      const clues = draft.games.emoji.topics[topicId].clues
      const copy = structuredClone(clues[index])
      const id = crypto.randomUUID()
      copy.id = `emoji-${id}`
      copy.publicId = `clue-${id}`
      clues.splice(index + 1, 0, copy)
    })
  }

  function removeEmojiClue(topicId: string, index: number) {
    updateConfig((draft) => {
      const clues = draft.games.emoji.topics[topicId].clues
      if (clues.length > 1) clues.splice(index, 1)
    })
  }

  function moveEmojiClue(topicId: string, index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(
      draft.games.emoji.topics[topicId].clues,
      index,
      offset,
    ))
  }

  function updateEmojiTopic(topicId: string, field: string, value: string) {
    updateConfig((draft) => {
      draft.games.emoji.topics[topicId][field] = value
    })
  }

  function updateEmojiClue(topicId: string, index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.emoji.topics[topicId].clues[index][field] = value
    })
  }

  function addStreetRound() {
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.street.rounds.push({
        id: `street-${id}`,
        publicId: `street-public-${id}`,
        scrambled: 'MOT',
        answer: 'Mot',
      })
    })
  }

  function duplicateStreetRound(index: number) {
    updateConfig((draft) => {
      const rounds = draft.games.street.rounds
      const copy = structuredClone(rounds[index])
      const id = crypto.randomUUID()
      copy.id = `street-${id}`
      copy.publicId = `street-public-${id}`
      rounds.splice(index + 1, 0, copy)
    })
  }

  function removeStreetRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.street.rounds.length > 1) draft.games.street.rounds.splice(index, 1)
    })
  }

  function moveStreetRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.street.rounds, index, offset))
  }

  function updateStreetRound(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.street.rounds[index][field] = value
    })
  }

  function addPriceRound() {
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.price.rounds.push({
        id: `price-${id}`,
        publicId: `price-public-${id}`,
        name: 'Nouveau produit',
        detail: 'Description du produit',
        image: null,
        icon: 'coffee',
        priceCents: 1000,
      })
    })
  }

  function duplicatePriceRound(index: number) {
    updateConfig((draft) => {
      const rounds = draft.games.price.rounds
      const copy = structuredClone(rounds[index])
      const id = crypto.randomUUID()
      copy.id = `price-${id}`
      copy.publicId = `price-public-${id}`
      rounds.splice(index + 1, 0, copy)
    })
  }

  function removePriceRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.price.rounds.length > 1) draft.games.price.rounds.splice(index, 1)
    })
  }

  function movePriceRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.price.rounds, index, offset))
  }

  function updatePriceRound(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.price.rounds[index][field] = value
    })
  }

  function addBarRound() {
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.bar.rounds.push({
        id: `bar-${id}`,
        publicId: `bar-public-${id}`,
        line: 'Nouvelle punchline',
        verdict: 'bar',
        source: null,
      })
    })
  }

  function duplicateBarRound(index: number) {
    updateConfig((draft) => {
      const rounds = draft.games.bar.rounds
      const copy = structuredClone(rounds[index])
      const id = crypto.randomUUID()
      copy.id = `bar-${id}`
      copy.publicId = `bar-public-${id}`
      rounds.splice(index + 1, 0, copy)
    })
  }

  function removeBarRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.bar.rounds.length > 1) draft.games.bar.rounds.splice(index, 1)
    })
  }

  function moveBarRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.bar.rounds, index, offset))
  }

  function updateBarRound(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.bar.rounds[index][field] = value
    })
  }

  function addWantedRound() {
    const alteredImage = media.mostWanted.find((path) => path.includes('-altered'))
      ?? media.mostWanted[0]
    const originalImage = media.mostWanted.find((path) => path.includes('-original'))
      ?? media.mostWanted[0]
    if (!alteredImage || !originalImage) {
      setErrors(['Ajoute d’abord des images locales dans public/most-wanted.'])
      return
    }
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.wanted.rounds.push({
        id: `wanted-${id}`,
        publicId: `wanted-public-${id}`,
        alteredImage,
        originalImage,
        answer: 'Nouvelle personne',
        acceptedAnswers: ['nouvelle personne'],
      })
    })
  }

  function duplicateWantedRound(index: number) {
    updateConfig((draft) => {
      const rounds = draft.games.wanted.rounds
      const copy = structuredClone(rounds[index])
      const id = crypto.randomUUID()
      copy.id = `wanted-${id}`
      copy.publicId = `wanted-public-${id}`
      rounds.splice(index + 1, 0, copy)
    })
  }

  function removeWantedRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.wanted.rounds.length > 1) draft.games.wanted.rounds.splice(index, 1)
    })
  }

  function moveWantedRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.wanted.rounds, index, offset))
  }

  function updateWantedRound(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.wanted.rounds[index][field] = value
    })
  }

  function addFocusRound() {
    const image = media.mostWanted[0]
    if (!image) {
      setErrors(['Ajoute d’abord une image locale dans la bibliothèque.'])
      return
    }
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.focus.rounds.push({
        id: `focus-${id}`,
        publicId: `focus-public-${id}`,
        image,
        answer: 'Nouvelle image',
        acceptedAnswers: ['nouvelle image'],
      })
    })
  }

  function duplicateFocusRound(index: number) {
    updateConfig((draft) => {
      const rounds = draft.games.focus.rounds
      const copy = structuredClone(rounds[index])
      const id = crypto.randomUUID()
      copy.id = `focus-${id}`
      copy.publicId = `focus-public-${id}`
      rounds.splice(index + 1, 0, copy)
    })
  }

  function removeFocusRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.focus.rounds.length > 1) draft.games.focus.rounds.splice(index, 1)
    })
  }

  function moveFocusRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.focus.rounds, index, offset))
  }

  function updateFocusRound(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.focus.rounds[index][field] = value
    })
  }

  function addSafeRound() {
    updateConfig((draft) => {
      draft.games.safe.rounds.push({
        id: `safe-${crypto.randomUUID()}`,
        pink: { code: '1234', clues: ['Le premier chiffre est un 1.', 'Le dernier chiffre est un 4.'] },
        cyan: { code: '4321', clues: ['Le premier chiffre est un 4.', 'Le dernier chiffre est un 1.'] },
      })
    })
  }

  function duplicateSafeRound(index: number) {
    updateConfig((draft) => {
      const copy = structuredClone(draft.games.safe.rounds[index])
      copy.id = `safe-${crypto.randomUUID()}`
      draft.games.safe.rounds.splice(index + 1, 0, copy)
    })
  }

  function removeSafeRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.safe.rounds.length > 1) draft.games.safe.rounds.splice(index, 1)
    })
  }

  function moveSafeRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.safe.rounds, index, offset))
  }

  function setSafeKind(index: number, kind: 'code' | 'word') {
    updateConfig((draft) => {
      const round = draft.games.safe.rounds[index]
      if ((round.kind ?? 'code') === kind) return
      round.kind = kind
      for (const team of ['pink', 'cyan'] as const) round[team].code = ''
    })
  }

  function updateSafeCrew(index: number, team: 'pink' | 'cyan', field: 'code' | 'clues', value: unknown) {
    updateConfig((draft) => {
      draft.games.safe.rounds[index][team][field] = value
    })
  }

  function addDyeTheme() {
    updateConfig((draft) => {
      draft.games.dye.themes.push({ id: `dye-${crypto.randomUUID()}`, theme: 'Nouveau thème' })
    })
  }

  function duplicateDyeTheme(index: number) {
    updateConfig((draft) => {
      const copy = structuredClone(draft.games.dye.themes[index])
      copy.id = `dye-${crypto.randomUUID()}`
      draft.games.dye.themes.splice(index + 1, 0, copy)
    })
  }

  function removeDyeTheme(index: number) {
    updateConfig((draft) => {
      if (draft.games.dye.themes.length > 1) draft.games.dye.themes.splice(index, 1)
    })
  }

  function moveDyeTheme(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.dye.themes, index, offset))
  }

  function updateDyeTheme(index: number, value: string) {
    updateConfig((draft) => {
      draft.games.dye.themes[index].theme = value
    })
  }

  function addAlibiScenario() {
    updateConfig((draft) => {
      draft.games.alibi.scenarios.push({
        id: `alibi-${crypto.randomUUID()}`,
        prompt: 'Nouvelle histoire commune.',
        questions: ['Première question ?', 'Deuxième question ?'],
      })
    })
  }

  function duplicateAlibiScenario(index: number) {
    updateConfig((draft) => {
      const copy = structuredClone(draft.games.alibi.scenarios[index])
      copy.id = `alibi-${crypto.randomUUID()}`
      draft.games.alibi.scenarios.splice(index + 1, 0, copy)
    })
  }

  function removeAlibiScenario(index: number) {
    updateConfig((draft) => {
      if (draft.games.alibi.scenarios.length > 1) draft.games.alibi.scenarios.splice(index, 1)
    })
  }

  function moveAlibiScenario(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.alibi.scenarios, index, offset))
  }

  function updateAlibiScenario(index: number, field: 'prompt' | 'questions', value: unknown) {
    updateConfig((draft) => {
      draft.games.alibi.scenarios[index][field] = value
    })
  }

  function addHeistWord() {
    updateConfig((draft) => {
      draft.games.heist.words.push('Nouveau mot')
    })
  }

  function duplicateHeistWord(index: number) {
    updateConfig((draft) => {
      draft.games.heist.words.splice(index + 1, 0, draft.games.heist.words[index])
    })
  }

  function removeHeistWord(index: number) {
    updateConfig((draft) => {
      if (draft.games.heist.words.length > 1) draft.games.heist.words.splice(index, 1)
    })
  }

  function moveHeistWord(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.heist.words, index, offset))
  }

  function updateHeistWord(index: number, value: string) {
    updateConfig((draft) => {
      draft.games.heist.words[index] = value
    })
  }

  function addFmRound() {
    updateConfig((draft) => {
      const id = crypto.randomUUID()
      draft.games.fm.rounds.push({
        id: `fm-${id}`,
        publicId: `fm-public-${id}`,
        modeLabel: 'Nouvelle épreuve',
        prompt: 'Trouve le titre ou l’artiste.',
        clueText: 'Nouvel indice',
        audioUrl: null,
        revealAudioUrl: null,
        title: 'Nouveau titre',
        artist: 'Nouvel artiste',
        acceptedAnswers: ['nouveau titre'],
        multiplier: 1,
        coverUrl: null,
        palette: null,
      })
    })
  }

  function duplicateFmRound(index: number) {
    updateConfig((draft) => {
      const rounds = draft.games.fm.rounds
      const copy = structuredClone(rounds[index])
      const id = crypto.randomUUID()
      copy.id = `fm-${id}`
      copy.publicId = `fm-public-${id}`
      rounds.splice(index + 1, 0, copy)
    })
  }

  function removeFmRound(index: number) {
    updateConfig((draft) => {
      if (draft.games.fm.rounds.length > 1) draft.games.fm.rounds.splice(index, 1)
    })
  }

  function moveFmRound(index: number, offset: -1 | 1) {
    updateConfig((draft) => moveItem(draft.games.fm.rounds, index, offset))
  }

  function updateFmRound(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.fm.rounds[index][field] = value
    })
  }

  function setFmColour(index: number, key: 'primary' | 'secondary' | 'text', value: string) {
    updateConfig((draft) => {
      const palette = draft.games.fm.rounds[index].palette
      if (palette) palette[key] = value
    })
  }

  async function resetFmPalette(index: number) {
    const url = config?.games.fm.rounds[index]?.coverUrl
    if (!url) return
    setErrors([])
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error('Pochette introuvable.')
      const palette = await coverPalette(await response.blob())
      if (!palette) throw new Error('Impossible de lire les couleurs de la pochette.')
      updateConfig((draft) => {
        draft.games.fm.rounds[index].palette = palette
      })
    } catch (error) {
      setErrors([String(error)])
    }
  }

  async function uploadFmCover(index: number, file: File | undefined) {
    if (!file || uploading) return
    setUploading(true)
    setErrors([])
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name} dépasse 10 Mo.`)
      const [base64, palette] = await Promise.all([fileToBase64(file), coverPalette(file)])
      const result = await new Promise<AdminMediaResult & { path?: string }>((resolve, reject) => {
        socket.timeout(60_000).emit(
          'admin:upload-media',
          { kind: 'vice-fm', cover: true, filename: file.name, base64 },
          (timeoutError: Error | null, response?: AdminMediaResult & { path?: string }) => {
            if (timeoutError || !response) reject(timeoutError ?? new Error('Aucune réponse.'))
            else resolve(response)
          },
        )
      })
      if (!result.ok) throw new Error(result.errors.join(' '))
      setMedia(result.media)
      const path = result.path
      if (!path) throw new Error('Aucun chemin reçu.')
      updateConfig((draft) => {
        draft.games.fm.rounds[index].coverUrl = path
        draft.games.fm.rounds[index].palette = palette
      })
      setNotice('Pochette importée localement.')
    } catch (error) {
      setErrors([String(error)])
    } finally {
      setUploading(false)
    }
  }

  // Uploads one picture through the shared admin path and sets the round field at once.
  async function uploadRoundPicture(
    slot: string,
    kind: 'most-wanted' | 'vice-price',
    file: File | undefined,
    apply: (draft: AdminConfig, path: string) => void,
  ) {
    if (!file || uploading) return
    setPictureErrors((current) => ({ ...current, [slot]: '' }))
    setUploading(true)
    try {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Format refusé. Utilise JPG, PNG, WebP ou GIF.')
      if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name} dépasse 10 Mo.`)
      const base64 = await fileToBase64(file)
      const result = await new Promise<AdminMediaResult & { path?: string }>((resolve, reject) => {
        socket.timeout(60_000).emit(
          'admin:upload-media',
          { kind, filename: file.name, base64 },
          (timeoutError: Error | null, response?: AdminMediaResult & { path?: string }) => {
            if (timeoutError || !response) reject(new Error('Le serveur ne répond pas. Réessaie.'))
            else resolve(response)
          },
        )
      })
      if (!result.ok) throw new Error(result.errors.join(' '))
      setMedia(result.media)
      const path = result.path
      if (!path) throw new Error('Aucun chemin reçu.')
      updateConfig((draft) => apply(draft, path))
      setNotice('Photo importée. Pense à enregistrer.')
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setPictureErrors((current) => ({ ...current, [slot]: `Échec de l’import : ${message}` }))
    } finally {
      setUploading(false)
    }
  }

  function renderPicture(options: {
    slot: string
    label: string
    src: string | null | undefined
    kind: 'most-wanted' | 'vice-price'
    library: string[]
    apply: (draft: AdminConfig, path: string) => void
    onPick: (path: string) => void
    onRemove?: () => void
  }) {
    const { slot, label, src, kind, library, apply, onPick, onRemove } = options
    const upload = (file: File | undefined) => void uploadRoundPicture(slot, kind, file, apply)
    return (
      <div className="admin-media-slot">
        <span className="admin-media-label">{label}</span>
        <div
          className="admin-media-drop"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); upload(event.dataTransfer.files?.[0]) }}
        >
          {src ? <img alt={label} src={src} /> : <span>Glisse une photo ici</span>}
        </div>
        <div className="admin-media-actions">
          <label className="secondary-button">
            {uploading ? 'Import…' : src ? 'Remplacer' : 'Importer une photo'}
            <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} hidden onChange={(event) => { upload(event.target.files?.[0]); event.target.value = '' }} type="file" />
          </label>
          {src && onRemove && <button aria-label={`Retirer ${label.toLowerCase()}`} onClick={onRemove} type="button"><Trash2 /></button>}
        </div>
        {pictureErrors[slot] && <p className="admin-media-error" role="alert">{pictureErrors[slot]}</p>}
        <label className="admin-media-pick">
          <span>Choisir un fichier déjà importé</span>
          <select value={src ?? ''} onChange={(event) => onPick(event.target.value)}>
            {(!src || onRemove) && <option value="">{onRemove ? 'Aucune photo' : '—'}</option>}
            {src && !library.includes(src) && <option value={src}>{mediaLabel(src)}</option>}
            {library.map((path) => <option key={path} value={path}>{mediaLabel(path)}</option>)}
          </select>
        </label>
      </div>
    )
  }

  // Uploads MP3 clips one after the other and sets each song field at once.
  async function uploadFmClips(index: number, items: { field: 'audioUrl' | 'revealAudioUrl'; file: File }[]) {
    if (items.length === 0 || uploading) return
    setUploading(true)
    for (const { field, file } of items) {
      const slot = `fm-${index}-${field}`
      setPictureErrors((current) => ({ ...current, [slot]: '' }))
      try {
        if (!/\.mp3$/i.test(file.name) && file.type !== 'audio/mpeg') throw new Error('Format refusé. Utilise un fichier MP3.')
        if (file.size > 25 * 1024 * 1024) throw new Error(`${file.name} dépasse 25 Mo.`)
        const base64 = await fileToBase64(file)
        const result = await new Promise<AdminMediaResult & { path?: string }>((resolve, reject) => {
          socket.timeout(60_000).emit(
            'admin:upload-media',
            { kind: 'vice-fm', clip: true, filename: file.name, base64 },
            (timeoutError: Error | null, response?: AdminMediaResult & { path?: string }) => {
              if (timeoutError || !response) reject(new Error('Le serveur ne répond pas. Réessaie.'))
              else resolve(response)
            },
          )
        })
        if (!result.ok) throw new Error(result.errors.join(' '))
        setMedia(result.media)
        const path = result.path
        if (!path) throw new Error('Aucun chemin reçu.')
        setClipNames((current) => ({ ...current, [path]: file.name }))
        updateFmRound(index, field, path)
        setNotice('Extrait importé. Pense à enregistrer.')
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        setPictureErrors((current) => ({ ...current, [slot]: `Échec de l’import : ${message}` }))
      }
    }
    setUploading(false)
  }

  function removeFmCover(index: number) {
    updateConfig((draft) => {
      draft.games.fm.rounds[index].coverUrl = null
      draft.games.fm.rounds[index].palette = null
    })
  }

  async function uploadFiles(
    kind: 'most-wanted' | 'vice-price' | 'vice-fm',
    files: File[],
  ) {
    if (files.length === 0 || uploading) return
    setUploading(true)
    setErrors([])
    try {
      for (const file of files) {
        const imageKind = kind === 'most-wanted' || kind === 'vice-price'
        const maximum = imageKind ? 10 * 1024 * 1024 : 25 * 1024 * 1024
        if (file.size > maximum) {
          throw new Error(`${file.name} dépasse ${imageKind ? '10' : '25'} Mo.`)
        }
        const base64 = await fileToBase64(file)
        const result = await new Promise<AdminMediaResult>((resolve, reject) => {
          socket.timeout(60_000).emit(
            'admin:upload-media',
            { kind, filename: file.name, base64 },
            (timeoutError: Error | null, response?: AdminMediaResult) => {
              if (timeoutError || !response) reject(timeoutError ?? new Error('Aucune réponse.'))
              else resolve(response)
            },
          )
        })
        if (!result.ok) throw new Error(result.errors.join(' '))
        setMedia(result.media)
      }
      setNotice(`${files.length} fichier${files.length === 1 ? '' : 's'} importé${files.length === 1 ? '' : 's'} localement.`)
    } catch (error) {
      setErrors([String(error)])
    } finally {
      setUploading(false)
    }
  }

  function deleteMedia(path: string) {
    if (config && configUsesMedia(config, path)) {
      setErrors(['Ce fichier est encore utilisé par une manche du brouillon.'])
      return
    }
    if (!window.confirm(`Supprimer définitivement ${mediaLabel(path)} ?`)) return
    socket.emit('admin:delete-media', path, (result: AdminMediaResult) => {
      if (!result.ok) {
        setErrors(result.errors)
        return
      }
      setMedia(result.media)
      setNotice('Fichier local supprimé.')
    })
  }

  function refreshHistory() {
    socket.emit('admin:get-history', (result: AdminHistoryResult) => {
      if (result.ok) setBackups(result.backups)
    })
  }

  function restoreBackup(backup: AdminBackup) {
    if (!savedConfig || !window.confirm(`Restaurer la révision ${backup.revision} ?`)) return
    socket.emit(
      'admin:restore-config',
      { backupId: backup.id, expectedRevision: savedConfig.revision },
      (result: AdminRestoreResult) => {
        if (!result.ok) {
          setErrors(result.errors)
          return
        }
        loadConfig(result.config)
        setBackups(result.backups)
        setNotice(`Révision ${backup.revision} restaurée comme nouvelle version.`)
      },
    )
  }

  function applyJson() {
    try {
      const parsed = JSON.parse(jsonText) as AdminConfig
      setConfig(parsed)
      setErrors([])
      setNotice('JSON appliqué au brouillon. Enregistre pour le rendre actif.')
    } catch (error) {
      setErrors([`JSON invalide : ${String(error)}`])
    }
  }

  function save() {
    if (!config || !savedConfig || saving) return
    setSaving(true)
    setErrors([])
    socket.timeout(10_000).emit(
      'admin:save-config',
      { config, expectedRevision: savedConfig.revision },
      (timeoutError: Error | null, result?: AdminResult) => {
        setSaving(false)
        if (timeoutError || !result) {
          setErrors(['Le serveur n’a pas répondu. Réessaie après avoir actualisé la page.'])
          return
        }
        if (!result.ok) {
          setErrors(result.errors)
          return
        }
        loadConfig(result.config)
        refreshHistory()
        setNotice('')
        setSavedFlash(`Enregistré · révision ${result.config.revision}`)
      },
    )
  }

  function reload() {
    socket.emit('admin:get-config', (result: AdminResult) => {
      if (result.ok) {
        loadConfig(result.config)
        setNotice('Brouillon annulé.')
      } else {
        setErrors(result.errors)
      }
    })
  }

  function resetDefaults() {
    if (!savedConfig || !window.confirm('Restaurer toute la configuration d’origine ?')) return
    socket.emit('admin:reset-config', savedConfig.revision, (result: AdminResult) => {
      if (result.ok) {
        loadConfig(result.config)
        refreshHistory()
        setNotice('Configuration d’origine restaurée.')
      } else {
        setErrors(result.errors)
      }
    })
  }

  useEffect(() => {
    const isDirty = Boolean(config && savedConfig && JSON.stringify(config) !== JSON.stringify(savedConfig))
    dirtyRef.current = isDirty
    saveRef.current = () => { if (isDirty && connected) save() }
  })

  useEffect(() => {
    if (!savedFlash) return
    const timer = window.setTimeout(() => setSavedFlash(''), 4000)
    return () => window.clearTimeout(timer)
  }, [savedFlash])

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveRef.current()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  function openSection(id: AdminSectionId) {
    setActiveSection(id)
    const nav = document.querySelector('.admin-section-nav')
    if (nav && window.scrollY > (nav as HTMLElement).offsetTop) window.scrollTo({ top: 0 })
  }

  if (!config || !savedConfig) {
    return (
      <main className="admin-page">
        <div className="admin-loading">Chargement de la configuration…</div>
      </main>
    )
  }

  const dirty = JSON.stringify(config) !== JSON.stringify(savedConfig)
  const missingSegments = Object.keys(segmentLabels)
    .filter((segment) => !config.sequence.includes(segment))
  const heistRequiredWords = config.games.heist.turns * config.games.heist.wordsPerTurn

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <p className="eyebrow">CONSOLE HÔTE{isHostedOnline() ? '' : ' · LOCAL UNIQUEMENT'}</p>
          <h1>Éditeur de la soirée</h1>
        </div>
        <div className="admin-header-actions">
          <span className={`admin-connection ${connected ? 'is-live' : ''}`}>
            {connected ? 'Connecté' : 'Déconnecté'}
          </span>
          <a className="secondary-button" href="/host">Retour à l’hôte</a>
        </div>
      </header>

      <div className={`admin-toolbar admin-frame-toolbar ${dirty ? 'admin-frame-is-dirty' : ''}`}>
        <span>Révision {savedConfig.revision}</span>
        <strong aria-live="polite" className="admin-frame-state">
          {dirty
            ? '● Modifications non enregistrées'
            : savedFlash
              ? <><Check size={15} /> {savedFlash}</>
              : 'Tout est enregistré'}
        </strong>
        <button className="secondary-button" disabled={!dirty} onClick={reload} type="button">
          <X size={17} /> Annuler
        </button>
        <button className="primary-button" disabled={!dirty || saving || !connected} onClick={save} title="Enregistrer (⌘S)" type="button">
          <Save size={17} /> {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>

      <nav className="admin-section-nav" aria-label="Sections de l’éditeur">
        <label>
          <span>Modifier</span>
          <select
            onChange={(event) => openSection(event.target.value as AdminSectionId)}
            value={activeSection}
          >
            {adminSectionGroups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.ids.map((id) => <option key={id} value={id}>{adminSectionLabel(id)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="admin-frame-groups">
          {adminSectionGroups.map((group) => (
            <div className="admin-frame-group" key={group.label} role="group" aria-label={group.label}>
              <span className="admin-frame-group-label">{group.label}</span>
              {group.ids.map((id) => (
                <button
                  aria-current={activeSection === id ? 'page' : undefined}
                  className={activeSection === id ? 'is-active' : ''}
                  key={id}
                  onClick={() => openSection(id)}
                  type="button"
                >
                  {adminSectionLabel(id)}
                </button>
              ))}
            </div>
          ))}
        </div>
      </nav>

      {notice && <p className="admin-notice"><Check size={18} /> {notice}</p>}
      {errors.length > 0 && (
        <section className="admin-errors" role="alert">
          <strong>La configuration n’a pas été enregistrée.</strong>
          <ul>
            {errors.map((error) => {
              const item = describeAdminError(error)
              return (
                <li key={error}>
                  {item.text}
                  {item.section && item.section !== activeSection && (
                    <button className="admin-frame-error-link" onClick={() => openSection(item.section!)} type="button">
                      Aller à {adminSectionLabel(item.section)}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="admin-section" hidden={activeSection !== 'event'}>
        <div className="admin-section-heading">
          <div><span>01</span><h2>Soirée et crews</h2></div>
          <p>Ces valeurs apparaissent sur tous les écrans.</p>
        </div>
        <div className="admin-fields-grid">
          <label><span>Nom de la soirée</span><input value={config.event.title} onChange={(event) => updateText(['event', 'title'], event.target.value)} /></label>
          <label><span>Date</span><input type="date" value={config.event.date} onChange={(event) => updateText(['event', 'date'], event.target.value)} /></label>
          <label><span>Code de salle</span><input maxLength={8} value={config.event.roomCode} onChange={(event) => updateText(['event', 'roomCode'], event.target.value.toUpperCase())} /></label>
          <label><span>Nom du crew rose</span><input value={config.teams.pink.name} onChange={(event) => updateText(['teams', 'pink', 'name'], event.target.value)} /></label>
          <label><span>Nom du crew cyan</span><input value={config.teams.cyan.name} onChange={(event) => updateText(['teams', 'cyan', 'name'], event.target.value)} /></label>
          <label><span>Gain du buzzer (K$)</span><input min="0" max="1000" step="0.5" type="number" value={config.buzzer.points / 10} onChange={(event) => updateNumber(['buzzer', 'points'], event.target.value, 10)} /></label>
        </div>
        {config.labels && (
          <>
            <div className="admin-section-heading admin-subheading">
              <div><h2>Vocabulaire du casse</h2></div>
              <p>Les six mots du thème, sur tous les écrans.</p>
            </div>
            <div className="admin-fields-grid">
              <label><span>Équipe (un crew)</span><input maxLength={24} value={config.labels.crew} onChange={(event) => updateText(['labels', 'crew'], event.target.value)} /></label>
              <label><span>Tableau des scores</span><input maxLength={24} value={config.labels.ledger} onChange={(event) => updateText(['labels', 'ledger'], event.target.value)} /></label>
              <label><span>Gagnant final</span><input maxLength={24} value={config.labels.topCrew} onChange={(event) => updateText(['labels', 'topCrew'], event.target.value)} /></label>
              <label><span>Total avant The Heist</span><input maxLength={24} value={config.labels.fund} onChange={(event) => updateText(['labels', 'fund'], event.target.value)} /></label>
              <label><span>Total après The Heist</span><input maxLength={24} value={config.labels.take} onChange={(event) => updateText(['labels', 'take'], event.target.value)} /></label>
              <label><span>Comptes scellés</span><input maxLength={24} value={config.labels.dark} onChange={(event) => updateText(['labels', 'dark'], event.target.value)} /></label>
            </div>
            {config.ending && (
              <>
                <div className="admin-section-heading admin-subheading">
                  <div><h2>La fin de la soirée</h2></div>
                  <p>Les totaux des crews sont cachés sur la télé et les téléphones jusqu’à la révélation finale.</p>
                </div>
                <div className="admin-fields-grid">
                  <label className="admin-switch-field"><span>Comptes scellés</span><input checked={Boolean(config.ending.darkLedger)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['ending', 'darkLedger'], event.target.checked))} type="checkbox" /></label>
                  <label><span>Scellés à partir de</span><select value={config.ending.darkFrom} onChange={(event) => updateText(['ending', 'darkFrom'], event.target.value)}>{config.sequence.filter((segment: string) => segment !== 'quiz').map((segment: string) => <option key={segment} value={segment}>{segmentDisplayName(config, segment)}</option>)}</select></label>
                  <label className="admin-switch-field"><span>La soirée en chiffres</span><input checked={Boolean(config.ending.nightInNumbers)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['ending', 'nightInNumbers'], event.target.checked))} type="checkbox" /></label>
                </div>
              </>
            )}
            {config.moles && (
              <>
                <div className="admin-section-heading admin-subheading">
                  <div><h2>Les taupes</h2></div>
                  <p>Une taupe par crew, démasquée au verdict final. Il faut trois joueurs par crew.</p>
                </div>
                <div className="admin-fields-grid">
                  <label className="admin-switch-field"><span>Taupes en jeu</span><input checked={Boolean(config.moles.enabled)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['moles', 'enabled'], event.target.checked))} type="checkbox" /></label>
                  <label><span>Gain par contrat (K$)</span><input min="0" max="500" step="0.5" type="number" value={config.moles.contractPoints / 10} onChange={(event) => updateNumber(['moles', 'contractPoints'], event.target.value, 10)} /></label>
                  <label><span>Bonus des trois contrats (K$)</span><input min="0" max="500" step="0.5" type="number" value={config.moles.bonusPoints / 10} onChange={(event) => updateNumber(['moles', 'bonusPoints'], event.target.value, 10)} /></label>
                  <label><span>Secondes perdues par le Blackout</span><input min="1" max="30" type="number" value={config.moles.blackoutSeconds} onChange={(event) => updateNumber(['moles', 'blackoutSeconds'], event.target.value)} /></label>
                  <div className="admin-wide-field admin-vote-points">
                    <span>Votes de suspicion après</span>
                    <div>
                      {config.sequence.filter((segment: string) => segment !== 'quiz').map((segment: string) => {
                        const chosen: string[] = config.moles.voteAfter ?? []
                        const checked = chosen.includes(segment)
                        // A vote follows a game played before the accusation. A later game can only be unticked.
                        const tooLate = config.sequence.indexOf(segment) >= config.sequence.indexOf(config.moles.accusationBefore)
                        return (
                          <label className={`admin-switch-field ${tooLate && !checked ? 'is-off' : ''}`} key={segment}>
                            <span>{segmentDisplayName(config, segment)}</span>
                            <input
                              checked={checked}
                              disabled={tooLate && !checked}
                              onChange={(event) => updateConfig((draft) => setAtPath(
                                draft,
                                ['moles', 'voteAfter'],
                                // Kept in the order of the show.
                                config.sequence.filter((candidate: string) => (candidate === segment ? event.target.checked : chosen.includes(candidate))),
                              ))}
                              type="checkbox"
                            />
                          </label>
                        )
                      })}
                    </div>
                  </div>
                  <label><span>Durée d’un vote (secondes)</span><input min="10" max="120" type="number" value={config.moles.voteSeconds} onChange={(event) => updateNumber(['moles', 'voteSeconds'], event.target.value)} /></label>
                  <label><span>Gain d’une accusation (K$)</span><input min="0" max="500" step="0.5" type="number" value={config.moles.accusationPoints / 10} onChange={(event) => updateNumber(['moles', 'accusationPoints'], event.target.value, 10)} /></label>
                  <label><span>Gain d’une mission (K$)</span><input min="0" max="500" step="0.5" type="number" value={config.moles.missionPoints / 10} onChange={(event) => updateNumber(['moles', 'missionPoints'], event.target.value, 10)} /></label>
                  <label><span>Bonnes réponses d’une mission</span><input min="1" max="5" type="number" value={config.moles.missionGoal} onChange={(event) => updateNumber(['moles', 'missionGoal'], event.target.value)} /></label>
                  <label><span>Accusation avant</span><select value={config.moles.accusationBefore} onChange={(event) => updateText(['moles', 'accusationBefore'], event.target.value)}>{config.sequence.filter((segment: string) => segment !== 'quiz').map((segment: string) => <option key={segment} value={segment}>{segmentDisplayName(config, segment)}</option>)}</select></label>
                </div>
              </>
            )}
          </>
        )}
        {config.raids && (
          <>
            <div className="admin-section-heading admin-subheading">
              <div><h2>Descentes de police</h2></div>
              <p>Entre deux jeux, sans prévenir : tout le monde touche son téléphone, le plus lent est attrapé et son crew paie l’amende.</p>
            </div>
            <div className="admin-fields-grid">
              <label className="admin-switch-field"><span>Descentes de police</span><input checked={Boolean(config.raids.enabled)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['raids', 'enabled'], event.target.checked))} type="checkbox" /></label>
              <label><span>Nombre de descentes dans la soirée (0 à 10)</span><input min="0" max="10" type="number" value={config.raids.count} onChange={(event) => updateNumber(['raids', 'count'], event.target.value)} /></label>
              <label><span>Amende (K$)</span><input min="0" max="100" step="0.5" type="number" value={config.raids.finePoints / 10} onChange={(event) => updateNumber(['raids', 'finePoints'], event.target.value, 10)} /></label>
              <label><span>Secondes pour toucher le téléphone (3 à 20)</span><input min="3" max="20" type="number" value={config.raids.tapSeconds} onChange={(event) => updateNumber(['raids', 'tapSeconds'], event.target.value)} /></label>
            </div>
          </>
        )}
        {config.loading && (
          <>
            <div className="admin-section-heading admin-subheading">
              <div><h2>Écrans de chargement</h2></div>
              <p>Entre deux jeux, la télé affiche une phrase au hasard. {'{joueur}'} devient le pseudo d’un joueur connecté qui a un crew.</p>
            </div>
            <div className="admin-fields-grid">
              <label className="admin-switch-field"><span>Écrans de chargement</span><input checked={Boolean(config.loading.enabled)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['loading', 'enabled'], event.target.checked))} type="checkbox" /></label>
              <label className="admin-wide-field"><span>Phrases (une par ligne, 60 au plus, 160 caractères chacune)</span>
                <textarea
                  defaultValue={config.loading.tips.join('\n')}
                  key={config.revision}
                  onChange={(event) => updateConfig((draft) => setAtPath(draft, ['loading', 'tips'], event.target.value.split('\n').map((line: string) => line.trim()).filter((line: string) => line.length > 0)))}
                  rows={12}
                />
              </label>
            </div>
          </>
        )}
        {config.crowdBets && (
          <>
            <div className="admin-section-heading admin-subheading">
              <div><h2>Les paris du public</h2></div>
              <p>Pendant un duel de The Switch ou The Alibi, les autres joueurs peuvent parier une fois sur l’issue.</p>
            </div>
            <div className="admin-fields-grid">
              <label className="admin-switch-field"><span>Paris du public</span><input checked={Boolean(config.crowdBets.enabled)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['crowdBets', 'enabled'], event.target.checked))} type="checkbox" /></label>
              <label><span>Mise d’un pari (K$)</span><input min="0" max="100" step="0.5" type="number" value={config.crowdBets.stakePoints / 10} onChange={(event) => updateNumber(['crowdBets', 'stakePoints'], event.target.value, 10)} /></label>
            </div>
          </>
        )}
        {config.sideJobs && (
          <>
            <div className="admin-section-heading admin-subheading">
              <div><h2>Jobs annexes</h2></div>
              <p>Un petit objectif secret pour chaque joueur loyal, révélé au verdict final.</p>
            </div>
            <div className="admin-fields-grid">
              <label className="admin-switch-field"><span>Jobs annexes</span><input checked={Boolean(config.sideJobs.enabled)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['sideJobs', 'enabled'], event.target.checked))} type="checkbox" /></label>
              <label><span>Gain d’un job rempli (K$)</span><input min="0" max="200" step="0.5" type="number" value={config.sideJobs.points / 10} onChange={(event) => updateNumber(['sideJobs', 'points'], event.target.value, 10)} /></label>
            </div>
          </>
        )}
        {config.sound && (
          <>
            <div className="admin-section-heading admin-subheading">
              <div><h2>Son de la télé</h2></div>
              <p>Le son joue sur le grand écran seulement. L’hôte peut le couper ou le baisser en direct.</p>
            </div>
            <div className="admin-fields-grid">
              <label className="admin-switch-field"><span>Son activé au départ</span><input checked={Boolean(config.sound.enabled)} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['sound', 'enabled'], event.target.checked))} type="checkbox" /></label>
              <label><span>Volume au départ (%)</span><input min="0" max="100" type="number" value={Math.round(config.sound.volume * 100)} onChange={(event) => updatePercent(['sound', 'volume'], event.target.value)} /></label>
              <label><span>Tic-tac à partir de (secondes, 0 = aucun)</span><input min="0" max="30" type="number" value={config.sound.tickFrom} onChange={(event) => updateNumber(['sound', 'tickFrom'], event.target.value)} /></label>
              <label><span>Musique d’ambiance (lobby et entre les jeux)</span><select value={config.sound.ambienceUrl ?? ''} onChange={(event) => updateConfig((draft) => setAtPath(draft, ['sound', 'ambienceUrl'], event.target.value || null))}><option value="">Aucune</option>{media.viceFm.map((path) => <option key={path} value={path}>{mediaLabel(path)}</option>)}</select></label>
              <label><span>Volume de la musique d’ambiance (%)</span><input min="0" max="100" type="number" value={Math.round(config.sound.ambienceVolume * 100)} onChange={(event) => updatePercent(['sound', 'ambienceVolume'], event.target.value)} /></label>
            </div>
          </>
        )}
      </section>

      <section className="admin-section" hidden={activeSection !== 'order'}>
        <div className="admin-section-heading">
          <div><span>02</span><h2>Ordre de la soirée</h2></div>
          <p>{config.games.quiz.name} reste premier. Le verdict final clôt la soirée. {config.games.buyin.name} ne peut pas être le dernier jeu.</p>
        </div>
        <div className="admin-sequence">
          {config.sequence.map((segment: string, index: number) => (
            <div className="admin-segment" key={segment}>
              <b>{index + 1}</b>
              <strong>
                {segmentDisplayName(config, segment)}
                {miniGameKeys.includes(gameKeyForSegment(segment)) && config.games[gameKeyForSegment(segment)]?.mini && <small className="admin-mini-tag">MINI</small>}
              </strong>
              <div>
                <button aria-label="Monter" disabled={index <= 1 || segment === 'quiz'} onClick={() => moveSegment(index, -1)} type="button"><ArrowUp /></button>
                <button aria-label="Descendre" disabled={index >= config.sequence.length - 1 || segment === 'quiz'} onClick={() => moveSegment(index, 1)} type="button"><ArrowDown /></button>
                <button aria-label="Retirer" disabled={segment === 'quiz'} onClick={() => removeSegment(index)} type="button"><X /></button>
              </div>
            </div>
          ))}
        </div>
        {missingSegments.length > 0 && (
          <div className="admin-add-segments">
            <span>Ajouter :</span>
            {missingSegments.map((segment) => (
              <button key={segment} onClick={() => addSegment(segment)} type="button">+ {segmentDisplayName(config, segment)}</button>
            ))}
          </div>
        )}
      </section>

      <section className="admin-section" hidden={activeSection !== 'rules'}>
        <div className="admin-section-heading">
          <div><span>03</span><h2>Temps et argent</h2></div>
          <p>Les changements prennent effet au prochain démarrage.</p>
        </div>
        <div className="admin-rules-grid">
          {ruleCards.map((card) => {
            const game = config.games[card.key]
            if (!game) return null
            return (
              <article className="admin-rule-card" key={card.key}>
                <h3>{game.name}</h3>
                <label className="admin-game-name"><span>Nom du jeu</span><input maxLength={40} value={game.name} onChange={(event) => updateText(['games', card.key, 'name'], event.target.value)} /></label>
                {card.key !== 'emoji' && <label className="admin-game-name"><span>Étape du casse (vide = masquée)</span><input maxLength={40} value={game.beat ?? ''} onChange={(event) => updateText(['games', card.key, 'beat'], event.target.value)} /></label>}
                {card.fields.map((field) => {
                  const fieldPath = field.path.join('.')
                  const value = field.path.reduce<any>((node, key) => node?.[key], game)
                  if (field.kind === 'switch') {
                    return (
                      <label className="admin-switch-field" key={fieldPath}>
                        <span>{field.label}</span>
                        <input
                          checked={Boolean(value)}
                          onChange={(event) => updateConfig((draft) => setAtPath(draft, ['games', card.key, ...field.path], event.target.checked))}
                          type="checkbox"
                        />
                      </label>
                    )
                  }
                  const factor = field.factor ?? 1
                  return (
                    <label key={fieldPath}>
                      <span>{field.label}</span>
                      <div>
                        <input
                          max={field.max / factor}
                          min={field.min / factor}
                          onChange={(event) => updateNumber(['games', card.key, ...field.path], event.target.value, factor)}
                          step={field.step}
                          type="number"
                          value={value / factor}
                        />
                        {field.unit && <em>{field.unit}</em>}
                      </div>
                    </label>
                  )
                })}
              </article>
            )
          })}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'quiz'}>
        <div className="admin-section-heading">
          <div><span>04</span><h2>Questions du Quiz</h2></div>
          <button className="primary-button admin-add-question" onClick={addQuizQuestion} type="button"><Plus size={17} /> Ajouter une question</button>
        </div>
        <div className="admin-question-list">
          {config.games.quiz.questions.map((question: AdminConfig, questionIndex: number) => (
            <article className="admin-question-card" key={question.id}>
              <div className="admin-question-toolbar">
                <strong>Question {questionIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={questionIndex === 0} onClick={() => moveQuizQuestion(questionIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={questionIndex === config.games.quiz.questions.length - 1} onClick={() => moveQuizQuestion(questionIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateQuizQuestion(questionIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.quiz.questions.length <= 1} onClick={() => removeQuizQuestion(questionIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <label className="admin-question-prompt"><span>Question</span><textarea maxLength={500} value={question.prompt} onChange={(event) => updateQuizQuestion(questionIndex, 'prompt', event.target.value)} /></label>
              <fieldset className="admin-options-editor">
                <legend>Réponses</legend>
                {question.options.map((option: string, optionIndex: number) => (
                  <label className={question.correctIndex === optionIndex ? 'is-correct' : ''} key={optionIndex}>
                    <input checked={question.correctIndex === optionIndex} name={`correct-${question.id}`} onChange={() => updateQuizQuestion(questionIndex, 'correctIndex', optionIndex)} type="radio" />
                    <span>{String.fromCharCode(65 + optionIndex)}</span>
                    <input maxLength={200} value={option} onChange={(event) => updateQuizOption(questionIndex, optionIndex, event.target.value)} />
                    {question.correctIndex === optionIndex && <Check aria-label="Bonne réponse" />}
                  </label>
                ))}
              </fieldset>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'emoji'}>
        <div className="admin-section-heading">
          <div><span>05</span><h2>Indices Emoji Gang</h2></div>
          <p>Modifie chaque thème, ses icônes et ses réponses.</p>
        </div>
        <div className="admin-topic-list">
          {emojiTopicIds.map((topicId, topicIndex) => {
            const topic = config.games.emoji.topics[topicId]
            return (
              <details className="admin-topic-editor" key={topicId} open={topicIndex === 0 ? true : undefined}>
                <summary>{topic.label}<span>{topic.clues.length} indice{topic.clues.length === 1 ? '' : 's'}</span></summary>
                <div className="admin-topic-fields">
                  <label><span>Nom du thème</span><input maxLength={60} value={topic.label} onChange={(event) => updateEmojiTopic(topicId, 'label', event.target.value)} /></label>
                  <label><span>Étape du casse (vide = masquée)</span><input maxLength={40} value={topic.beat ?? ''} onChange={(event) => updateEmojiTopic(topicId, 'beat', event.target.value)} /></label>
                  <label><span>Question</span><input maxLength={200} value={topic.prompt} onChange={(event) => updateEmojiTopic(topicId, 'prompt', event.target.value)} /></label>
                  <label><span>Règle téléphone</span><input maxLength={240} value={topic.instruction} onChange={(event) => updateEmojiTopic(topicId, 'instruction', event.target.value)} /></label>
                  <label><span>Règle télévision</span><input maxLength={240} value={topic.tvPrompt} onChange={(event) => updateEmojiTopic(topicId, 'tvPrompt', event.target.value)} /></label>
                </div>
                <div className="admin-clue-list">
                  {topic.clues.map((clue: AdminConfig, clueIndex: number) => (
                    <article className="admin-clue-card" key={clue.id}>
                      <div className="admin-question-toolbar">
                        <strong>Indice {clueIndex + 1}</strong>
                        <div>
                          <button aria-label="Monter" disabled={clueIndex === 0} onClick={() => moveEmojiClue(topicId, clueIndex, -1)} type="button"><ArrowUp /></button>
                          <button aria-label="Descendre" disabled={clueIndex === topic.clues.length - 1} onClick={() => moveEmojiClue(topicId, clueIndex, 1)} type="button"><ArrowDown /></button>
                          <button aria-label="Dupliquer" onClick={() => duplicateEmojiClue(topicId, clueIndex)} type="button"><Copy /></button>
                          <button aria-label="Supprimer" disabled={topic.clues.length <= 1} onClick={() => removeEmojiClue(topicId, clueIndex)} type="button"><Trash2 /></button>
                        </div>
                      </div>
                      <label className="admin-answer-field"><span>Réponse affichée</span><input maxLength={200} value={clue.answer} onChange={(event) => updateEmojiClue(topicId, clueIndex, 'answer', event.target.value)} /></label>
                      <label className="admin-emoji-field">
                        <span>Emojis affichés</span>
                        <div className="admin-emoji-preview" aria-label={`Aperçu : ${clue.emojis}`}>{clue.emojis}</div>
                        <input
                          autoComplete="off"
                          inputMode="text"
                          maxLength={80}
                          onChange={(event) => updateEmojiClue(topicId, clueIndex, 'emojis', event.target.value)}
                          placeholder="🎬 💖 🌴"
                          value={clue.emojis}
                        />
                        <small>Utilise ton clavier emoji. Sur Mac : Contrôle + Commande + Espace.</small>
                      </label>
                    </article>
                  ))}
                </div>
                <button className="secondary-button admin-add-round" onClick={() => addEmojiClue(topicId)} type="button"><Plus size={17} /> Ajouter un indice</button>
              </details>
            )
          })}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'street'}>
        <div className="admin-section-heading">
          <div><span>06</span><h2>Manches Street Scramble</h2></div>
          <button className="primary-button admin-add-question" onClick={addStreetRound} type="button"><Plus size={17} /> Ajouter un mot</button>
        </div>
        <div className="admin-street-list">
          {config.games.street.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-street-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Mot {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveStreetRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.street.rounds.length - 1} onClick={() => moveStreetRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateStreetRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.street.rounds.length <= 1} onClick={() => removeStreetRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-street-fields">
                <label><span>Lettres mélangées</span><input maxLength={60} value={round.scrambled} onChange={(event) => updateStreetRound(roundIndex, 'scrambled', event.target.value.toUpperCase())} /></label>
                <label><span>Réponse affichée</span><input maxLength={100} value={round.answer} onChange={(event) => updateStreetRound(roundIndex, 'answer', event.target.value)} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'price'}>
        <div className="admin-section-heading">
          <div><span>07</span><h2>Produits Vice Price</h2></div>
          <button className="primary-button admin-add-question" onClick={addPriceRound} type="button"><Plus size={17} /> Ajouter un produit</button>
        </div>
        <div className="admin-price-list">
          {config.games.price.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-price-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Produit {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => movePriceRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.price.rounds.length - 1} onClick={() => movePriceRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicatePriceRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.price.rounds.length <= 1} onClick={() => removePriceRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              {renderPicture({
                slot: `price-${round.id}`,
                label: 'Photo du produit',
                src: round.image,
                kind: 'vice-price',
                library: media.vicePrice,
                apply: (draft, path) => { draft.games.price.rounds[roundIndex].image = path },
                onPick: (path) => updatePriceRound(roundIndex, 'image', path || null),
                onRemove: () => updatePriceRound(roundIndex, 'image', null),
              })}
              <div className="admin-price-fields">
                <label><span>Produit</span><input maxLength={160} value={round.name} onChange={(event) => updatePriceRound(roundIndex, 'name', event.target.value)} /></label>
                <label><span>Prix réel</span><div className="admin-price-input"><input min="0.01" max="10000000" step="0.01" type="number" value={round.priceCents / 100} onChange={(event) => updatePriceRound(roundIndex, 'priceCents', Math.round(Number(event.target.value) * 100))} /><em>€</em></div></label>
                <label className="admin-wide-field"><span>Description</span><input maxLength={300} value={round.detail} onChange={(event) => updatePriceRound(roundIndex, 'detail', event.target.value)} /></label>
                <label className="admin-wide-field"><span>Icône de secours</span><select value={round.icon} onChange={(event) => updatePriceRound(roundIndex, 'icon', event.target.value)}>{VICE_PRICE_ICONS.map((icon) => <option key={icon} value={icon}>{priceIconLabels[icon] ?? icon}</option>)}</select></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'bar'}>
        <div className="admin-section-heading">
          <div><span>08</span><h2>Punchlines Bar ou pas Bar</h2></div>
          <button className="primary-button admin-add-question" onClick={addBarRound} type="button"><Plus size={17} /> Ajouter une punchline</button>
        </div>
        <div className="admin-price-list">
          {config.games.bar.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-price-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Punchline {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveBarRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.bar.rounds.length - 1} onClick={() => moveBarRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateBarRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.bar.rounds.length <= 1} onClick={() => removeBarRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-price-fields">
                <label className="admin-wide-field"><span>Punchline</span><textarea maxLength={500} value={round.line} onChange={(event) => updateBarRound(roundIndex, 'line', event.target.value)} /></label>
                <label><span>Verdict</span><select value={round.verdict} onChange={(event) => updateBarRound(roundIndex, 'verdict', event.target.value)}><option value="bar">Bar</option><option value="pas-bar">Pas Bar</option></select></label>
                <label><span>Source facultative</span><input maxLength={200} value={round.source ?? ''} onChange={(event) => updateBarRound(roundIndex, 'source', event.target.value.trim() ? event.target.value : null)} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'wanted'}>
        <div className="admin-section-heading">
          <div><span>09</span><h2>Photos Most Wanted</h2></div>
          <button className="primary-button admin-add-question" disabled={media.mostWanted.length === 0} onClick={addWantedRound} type="button"><Plus size={17} /> Ajouter une personne</button>
        </div>
        <div className="admin-wanted-list">
          {config.games.wanted.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-wanted-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Personne {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveWantedRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.wanted.rounds.length - 1} onClick={() => moveWantedRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateWantedRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.wanted.rounds.length <= 1} onClick={() => removeWantedRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-media-row">
                {renderPicture({
                  slot: `wanted-${round.id}-altered`,
                  label: 'Photo modifiée',
                  src: round.alteredImage,
                  kind: 'most-wanted',
                  library: media.mostWanted,
                  apply: (draft, path) => { draft.games.wanted.rounds[roundIndex].alteredImage = path },
                  onPick: (path) => { if (path) updateWantedRound(roundIndex, 'alteredImage', path) },
                })}
                {renderPicture({
                  slot: `wanted-${round.id}-original`,
                  label: 'Photo originale',
                  src: round.originalImage,
                  kind: 'most-wanted',
                  library: media.mostWanted,
                  apply: (draft, path) => { draft.games.wanted.rounds[roundIndex].originalImage = path },
                  onPick: (path) => { if (path) updateWantedRound(roundIndex, 'originalImage', path) },
                })}
              </div>
              <div className="admin-wanted-fields">
                <label><span>Réponse affichée</span><input maxLength={200} value={round.answer} onChange={(event) => updateWantedRound(roundIndex, 'answer', event.target.value)} /></label>
                <label><span>Réponses acceptées</span><textarea defaultValue={round.acceptedAnswers.join('\n')} onBlur={(event) => updateWantedRound(roundIndex, 'acceptedAnswers', parseAnswerLines(event.target.value))} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'focus'}>
        <div className="admin-section-heading">
          <div><span>10</span><h2>Images Vice Focus</h2></div>
          <button className="primary-button admin-add-question" disabled={media.mostWanted.length === 0} onClick={addFocusRound} type="button"><Plus size={17} /> Ajouter une image</button>
        </div>
        <div className="admin-wanted-list">
          {config.games.focus.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-wanted-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Image {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveFocusRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.focus.rounds.length - 1} onClick={() => moveFocusRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateFocusRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.focus.rounds.length <= 1} onClick={() => removeFocusRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-media-row">
                {renderPicture({
                  slot: `focus-${round.id}`,
                  label: 'Image à deviner',
                  src: round.image,
                  kind: 'most-wanted',
                  library: media.mostWanted,
                  apply: (draft, path) => { draft.games.focus.rounds[roundIndex].image = path },
                  onPick: (path) => { if (path) updateFocusRound(roundIndex, 'image', path) },
                })}
              </div>
              <div className="admin-wanted-fields">
                <label><span>Réponse affichée</span><input maxLength={200} value={round.answer} onChange={(event) => updateFocusRound(roundIndex, 'answer', event.target.value)} /></label>
                <label className="admin-wide-field"><span>Réponses acceptées</span><textarea defaultValue={round.acceptedAnswers.join('\n')} onBlur={(event) => updateFocusRound(roundIndex, 'acceptedAnswers', parseAnswerLines(event.target.value))} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'buyin'}>
        <div className="admin-section-heading">
          <div><span>11</span><h2>The Buy-In</h2></div>
          <p>Un pari secret juste avant le jeu suivant dans l’ordre de la soirée.</p>
        </div>
        <div className="admin-switch-overview">
          <article><b>01</b><strong>Le banquier</strong><span>Un joueur par crew, tiré au hasard, mise sur son téléphone pendant {config.games.buyin.durationMs / 1000} secondes.</span></article>
          <article><b>02</b><strong>La mise</strong><span>Par pas de {formatMoney(config.games.buyin.step)}, au maximum {formatMoney(config.games.buyin.maxBet)} et jamais plus que le total du crew.</span></article>
          <article><b>03</b><strong>Le secret</strong><span>Les montants restent cachés. Seul le fait d’avoir scellé est visible.</span></article>
          <article><b>04</b><strong>Le résultat</strong><span>Après le jeu, le crew qui a marqué le plus empoche sa mise. L’autre perd la sienne. Égalité : mises rendues.</span></article>
        </div>
        <p className="admin-switch-note">Le temps, le pas et la mise maximale se règlent dans « Temps et argent ».</p>
      </section>

      <section className="admin-section" hidden={activeSection !== 'heist'}>
        <div className="admin-section-heading">
          <div><span>12</span><h2>Mots The Heist</h2></div>
          <button className="primary-button admin-add-question" onClick={addHeistWord} type="button"><Plus size={17} /> Ajouter un mot</button>
        </div>
        <div className={`admin-word-count ${config.games.heist.words.length < heistRequiredWords ? 'is-short' : ''}`}>
          <strong>{config.games.heist.words.length}</strong>
          <span>/ {heistRequiredWords} mots requis</span>
        </div>
        <div className="admin-heist-words">
          {config.games.heist.words.map((word: string, wordIndex: number) => (
            <div className="admin-heist-word" key={wordIndex}>
              <b>{wordIndex + 1}</b>
              <input maxLength={100} value={word} onChange={(event) => updateHeistWord(wordIndex, event.target.value)} />
              <div>
                <button aria-label="Monter" disabled={wordIndex === 0} onClick={() => moveHeistWord(wordIndex, -1)} type="button"><ArrowUp /></button>
                <button aria-label="Descendre" disabled={wordIndex === config.games.heist.words.length - 1} onClick={() => moveHeistWord(wordIndex, 1)} type="button"><ArrowDown /></button>
                <button aria-label="Dupliquer" onClick={() => duplicateHeistWord(wordIndex)} type="button"><Copy /></button>
                <button aria-label="Supprimer" disabled={config.games.heist.words.length <= 1} onClick={() => removeHeistWord(wordIndex)} type="button"><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'safe'}>
        <div className="admin-section-heading">
          <div><span>13</span><h2>Coffres Safe Cracker</h2></div>
          <button className="primary-button admin-add-question" onClick={addSafeRound} type="button"><Plus size={17} /> Ajouter un coffre</button>
        </div>
        <p className="admin-switch-note">Chaque crew reçoit son coffre. Les indices (un par ligne) sont distribués aux téléphones du crew. Ensemble, ils doivent désigner un seul code.</p>
        <div className="admin-safe-list">
          {config.games.safe.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-safe-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Coffre {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveSafeRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.safe.rounds.length - 1} onClick={() => moveSafeRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateSafeRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.safe.rounds.length <= 1} onClick={() => removeSafeRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <label className="safe-admin-kind">
                <span>Type de coffre</span>
                <select value={round.kind === 'word' ? 'word' : 'code'} onChange={(event) => setSafeKind(roundIndex, event.target.value === 'word' ? 'word' : 'code')}>
                  <option value="code">Code à 4 chiffres</option>
                  <option value="word">Mot de 4 à 8 lettres</option>
                </select>
              </label>
              <div className="admin-safe-crews">
                {(['pink', 'cyan'] as const).map((team) => (
                  <div className={`admin-safe-crew team-${team}`} key={team}>
                    {round.kind === 'word' ? (
                      <label className="admin-safe-code safe-admin-word">
                        <span>Mot · crew {config.teams[team].name}</span>
                        <input autoCapitalize="characters" autoCorrect="off" maxLength={8} spellCheck={false} value={round[team].code} onChange={(event) => updateSafeCrew(roundIndex, team, 'code', event.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8))} />
                        {!/^[A-Z]{4,8}$/.test(round[team].code) && <small className="safe-admin-error">De 4 à 8 lettres.</small>}
                      </label>
                    ) : (
                      <label className="admin-safe-code"><span>Code · crew {config.teams[team].name}</span><input inputMode="numeric" maxLength={4} value={round[team].code} onChange={(event) => updateSafeCrew(roundIndex, team, 'code', event.target.value.replace(/\D/g, '').slice(0, 4))} /></label>
                    )}
                    <label><span>Indices ({round[team].clues.length}/6)</span><textarea value={round[team].clues.join('\n')} onBlur={(event) => updateSafeCrew(roundIndex, team, 'clues', parseLines(event.target.value))} onChange={(event) => updateSafeCrew(roundIndex, team, 'clues', event.target.value.split('\n'))} /></label>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'dye'}>
        <div className="admin-section-heading">
          <div><span>14</span><h2>Thèmes Dye Pack</h2></div>
          <button className="primary-button admin-add-question" onClick={addDyeTheme} type="button"><Plus size={17} /> Ajouter un thème</button>
        </div>
        <p className="admin-switch-note">Un thème par sac. Le sac explose à la fin de la manche. Aucun écran ne montre le temps.</p>
        <div className="admin-heist-words">
          {config.games.dye.themes.map((item: AdminConfig, themeIndex: number) => (
            <div className="admin-heist-word" key={item.id}>
              <b>{themeIndex + 1}</b>
              <input maxLength={120} value={item.theme} onChange={(event) => updateDyeTheme(themeIndex, event.target.value)} />
              <div>
                <button aria-label="Monter" disabled={themeIndex === 0} onClick={() => moveDyeTheme(themeIndex, -1)} type="button"><ArrowUp /></button>
                <button aria-label="Descendre" disabled={themeIndex === config.games.dye.themes.length - 1} onClick={() => moveDyeTheme(themeIndex, 1)} type="button"><ArrowDown /></button>
                <button aria-label="Dupliquer" onClick={() => duplicateDyeTheme(themeIndex)} type="button"><Copy /></button>
                <button aria-label="Supprimer" disabled={config.games.dye.themes.length <= 1} onClick={() => removeDyeTheme(themeIndex)} type="button"><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'alibi'}>
        <div className="admin-section-heading">
          <div><span>15</span><h2>Scénarios The Alibi</h2></div>
          <button className="primary-button admin-add-question" onClick={addAlibiScenario} type="button"><Plus size={17} /> Ajouter un scénario</button>
        </div>
        <p className="admin-switch-note">Le tour n utilise le scénario n. Les questions (une par ligne, 8 au maximum) sont posées dans l’ordre.</p>
        <div className="admin-safe-list">
          {config.games.alibi.scenarios.map((scenario: AdminConfig, scenarioIndex: number) => (
            <article className="admin-safe-card" key={scenario.id}>
              <div className="admin-question-toolbar">
                <strong>Scénario {scenarioIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={scenarioIndex === 0} onClick={() => moveAlibiScenario(scenarioIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={scenarioIndex === config.games.alibi.scenarios.length - 1} onClick={() => moveAlibiScenario(scenarioIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateAlibiScenario(scenarioIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.alibi.scenarios.length <= 1} onClick={() => removeAlibiScenario(scenarioIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-safe-crew">
                <label><span>Histoire commune</span><input maxLength={300} value={scenario.prompt} onChange={(event) => updateAlibiScenario(scenarioIndex, 'prompt', event.target.value)} /></label>
                <label><span>Questions ({scenario.questions.length}/8)</span><textarea value={scenario.questions.join('\n')} onBlur={(event) => updateAlibiScenario(scenarioIndex, 'questions', parseLines(event.target.value))} onChange={(event) => updateAlibiScenario(scenarioIndex, 'questions', event.target.value.split('\n'))} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'switch'}>
        <div className="admin-section-heading">
          <div><span>16</span><h2>The Switch</h2></div>
          <p>Le jeu crée automatiquement les duels entre les deux crews.</p>
        </div>
        <div className="admin-switch-overview">
          <article><b>01</b><strong>Le sac</strong><span>L’initié voit si son sac contient {formatMoney(config.games.switch.points)} ou s’il est vide.</span></article>
          <article><b>02</b><strong>Le bluff</strong><span>Il dispose de {config.games.switch.bluffDurationMs / 1000} secondes pour convaincre son adversaire.</span></article>
          <article><b>03</b><strong>La décision</strong><span>Le décideur choisit de garder les sacs ou de les échanger.</span></article>
          <article><b>04</b><strong>Le gain</strong><span>Le joueur qui finit avec le sac plein rapporte {formatMoney(config.games.switch.points)} à son crew.</span></article>
        </div>
        <p className="admin-switch-note">Le temps de bluff, le nom du jeu et le gain se règlent dans « Temps et argent ».</p>
      </section>

      <section className="admin-section" hidden={activeSection !== 'fm'}>
        <div className="admin-section-heading">
          <div><span>17</span><h2>Pistes Vice FM</h2></div>
          <button className="primary-button admin-add-question" onClick={addFmRound} type="button"><Plus size={17} /> Ajouter une piste</button>
        </div>
        <div className="admin-fm-list">
          {config.games.fm.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-fm-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Piste {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveFmRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.fm.rounds.length - 1} onClick={() => moveFmRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateFmRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.fm.rounds.length <= 1} onClick={() => removeFmRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-fm-fields">
                <label><span>Mode</span><input maxLength={80} value={round.modeLabel} onChange={(event) => updateFmRound(roundIndex, 'modeLabel', event.target.value)} /></label>
                <label><span>Multiplicateur</span><select value={round.multiplier} onChange={(event) => updateFmRound(roundIndex, 'multiplier', Number(event.target.value))}><option value={1}>Gains normaux</option><option value={2}>Gains ×2</option></select></label>
                <label className="admin-wide-field"><span>Consigne</span><input maxLength={300} value={round.prompt} onChange={(event) => updateFmRound(roundIndex, 'prompt', event.target.value)} /></label>
                <label className="admin-wide-field"><span>Indice texte facultatif</span><input maxLength={500} value={round.clueText ?? ''} onChange={(event) => updateFmRound(roundIndex, 'clueText', event.target.value.trim() ? event.target.value : null)} /></label>
                <label><span>Titre</span><input maxLength={200} value={round.title} onChange={(event) => updateFmRound(roundIndex, 'title', event.target.value)} /></label>
                <label><span>Artiste</span><input maxLength={200} value={round.artist} onChange={(event) => updateFmRound(roundIndex, 'artist', event.target.value)} /></label>
                <label className="admin-wide-field"><span>Réponses acceptées</span><textarea defaultValue={round.acceptedAnswers.join('\n')} onBlur={(event) => updateFocusRound(roundIndex, 'acceptedAnswers', parseAnswerLines(event.target.value))} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'buyin'}>
        <div className="admin-section-heading">
          <div><span>11</span><h2>The Buy-In</h2></div>
          <p>Un pari secret juste avant le jeu suivant dans l’ordre de la soirée.</p>
        </div>
        <div className="admin-switch-overview">
          <article><b>01</b><strong>Le banquier</strong><span>Un joueur par crew, tiré au hasard, mise sur son téléphone pendant {config.games.buyin.durationMs / 1000} secondes.</span></article>
          <article><b>02</b><strong>La mise</strong><span>Par pas de {formatMoney(config.games.buyin.step)}, au maximum {formatMoney(config.games.buyin.maxBet)} et jamais plus que le total du crew.</span></article>
          <article><b>03</b><strong>Le secret</strong><span>Les montants restent cachés. Seul le fait d’avoir scellé est visible.</span></article>
          <article><b>04</b><strong>Le résultat</strong><span>Après le jeu, le crew qui a marqué le plus empoche sa mise. L’autre perd la sienne. Égalité : mises rendues.</span></article>
        </div>
        <p className="admin-switch-note">Le temps, le pas et la mise maximale se règlent dans « Temps et argent ».</p>
      </section>

      <section className="admin-section" hidden={activeSection !== 'heist'}>
        <div className="admin-section-heading">
          <div><span>12</span><h2>Mots The Heist</h2></div>
          <button className="primary-button admin-add-question" onClick={addHeistWord} type="button"><Plus size={17} /> Ajouter un mot</button>
        </div>
        <div className={`admin-word-count ${config.games.heist.words.length < heistRequiredWords ? 'is-short' : ''}`}>
          <strong>{config.games.heist.words.length}</strong>
          <span>/ {heistRequiredWords} mots requis</span>
        </div>
        <div className="admin-heist-words">
          {config.games.heist.words.map((word: string, wordIndex: number) => (
            <div className="admin-heist-word" key={wordIndex}>
              <b>{wordIndex + 1}</b>
              <input maxLength={100} value={word} onChange={(event) => updateHeistWord(wordIndex, event.target.value)} />
              <div>
                <button aria-label="Monter" disabled={wordIndex === 0} onClick={() => moveHeistWord(wordIndex, -1)} type="button"><ArrowUp /></button>
                <button aria-label="Descendre" disabled={wordIndex === config.games.heist.words.length - 1} onClick={() => moveHeistWord(wordIndex, 1)} type="button"><ArrowDown /></button>
                <button aria-label="Dupliquer" onClick={() => duplicateHeistWord(wordIndex)} type="button"><Copy /></button>
                <button aria-label="Supprimer" disabled={config.games.heist.words.length <= 1} onClick={() => removeHeistWord(wordIndex)} type="button"><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'safe'}>
        <div className="admin-section-heading">
          <div><span>13</span><h2>Coffres Safe Cracker</h2></div>
          <button className="primary-button admin-add-question" onClick={addSafeRound} type="button"><Plus size={17} /> Ajouter un coffre</button>
        </div>
        <p className="admin-switch-note">Chaque crew reçoit son coffre. Les indices (un par ligne) sont distribués aux téléphones du crew. Ensemble, ils doivent désigner un seul code.</p>
        <div className="admin-safe-list">
          {config.games.safe.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-safe-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Coffre {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveSafeRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.safe.rounds.length - 1} onClick={() => moveSafeRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateSafeRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.safe.rounds.length <= 1} onClick={() => removeSafeRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <label className="safe-admin-kind">
                <span>Type de coffre</span>
                <select value={round.kind === 'word' ? 'word' : 'code'} onChange={(event) => setSafeKind(roundIndex, event.target.value === 'word' ? 'word' : 'code')}>
                  <option value="code">Code à 4 chiffres</option>
                  <option value="word">Mot de 4 à 8 lettres</option>
                </select>
              </label>
              <div className="admin-safe-crews">
                {(['pink', 'cyan'] as const).map((team) => (
                  <div className={`admin-safe-crew team-${team}`} key={team}>
                    {round.kind === 'word' ? (
                      <label className="admin-safe-code safe-admin-word">
                        <span>Mot · crew {config.teams[team].name}</span>
                        <input autoCapitalize="characters" autoCorrect="off" maxLength={8} spellCheck={false} value={round[team].code} onChange={(event) => updateSafeCrew(roundIndex, team, 'code', event.target.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8))} />
                        {!/^[A-Z]{4,8}$/.test(round[team].code) && <small className="safe-admin-error">De 4 à 8 lettres.</small>}
                      </label>
                    ) : (
                      <label className="admin-safe-code"><span>Code · crew {config.teams[team].name}</span><input inputMode="numeric" maxLength={4} value={round[team].code} onChange={(event) => updateSafeCrew(roundIndex, team, 'code', event.target.value.replace(/\D/g, '').slice(0, 4))} /></label>
                    )}
                    <label><span>Indices ({round[team].clues.length}/6)</span><textarea value={round[team].clues.join('\n')} onBlur={(event) => updateSafeCrew(roundIndex, team, 'clues', parseLines(event.target.value))} onChange={(event) => updateSafeCrew(roundIndex, team, 'clues', event.target.value.split('\n'))} /></label>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'dye'}>
        <div className="admin-section-heading">
          <div><span>14</span><h2>Thèmes Dye Pack</h2></div>
          <button className="primary-button admin-add-question" onClick={addDyeTheme} type="button"><Plus size={17} /> Ajouter un thème</button>
        </div>
        <p className="admin-switch-note">Un thème par sac. Le sac explose à la fin de la manche. Aucun écran ne montre le temps.</p>
        <div className="admin-heist-words">
          {config.games.dye.themes.map((item: AdminConfig, themeIndex: number) => (
            <div className="admin-heist-word" key={item.id}>
              <b>{themeIndex + 1}</b>
              <input maxLength={120} value={item.theme} onChange={(event) => updateDyeTheme(themeIndex, event.target.value)} />
              <div>
                <button aria-label="Monter" disabled={themeIndex === 0} onClick={() => moveDyeTheme(themeIndex, -1)} type="button"><ArrowUp /></button>
                <button aria-label="Descendre" disabled={themeIndex === config.games.dye.themes.length - 1} onClick={() => moveDyeTheme(themeIndex, 1)} type="button"><ArrowDown /></button>
                <button aria-label="Dupliquer" onClick={() => duplicateDyeTheme(themeIndex)} type="button"><Copy /></button>
                <button aria-label="Supprimer" disabled={config.games.dye.themes.length <= 1} onClick={() => removeDyeTheme(themeIndex)} type="button"><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'alibi'}>
        <div className="admin-section-heading">
          <div><span>15</span><h2>Scénarios The Alibi</h2></div>
          <button className="primary-button admin-add-question" onClick={addAlibiScenario} type="button"><Plus size={17} /> Ajouter un scénario</button>
        </div>
        <p className="admin-switch-note">Le tour n utilise le scénario n. Les questions (une par ligne, 8 au maximum) sont posées dans l’ordre.</p>
        <div className="admin-safe-list">
          {config.games.alibi.scenarios.map((scenario: AdminConfig, scenarioIndex: number) => (
            <article className="admin-safe-card" key={scenario.id}>
              <div className="admin-question-toolbar">
                <strong>Scénario {scenarioIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={scenarioIndex === 0} onClick={() => moveAlibiScenario(scenarioIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={scenarioIndex === config.games.alibi.scenarios.length - 1} onClick={() => moveAlibiScenario(scenarioIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateAlibiScenario(scenarioIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.alibi.scenarios.length <= 1} onClick={() => removeAlibiScenario(scenarioIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-safe-crew">
                <label><span>Histoire commune</span><input maxLength={300} value={scenario.prompt} onChange={(event) => updateAlibiScenario(scenarioIndex, 'prompt', event.target.value)} /></label>
                <label><span>Questions ({scenario.questions.length}/8)</span><textarea value={scenario.questions.join('\n')} onBlur={(event) => updateAlibiScenario(scenarioIndex, 'questions', parseLines(event.target.value))} onChange={(event) => updateAlibiScenario(scenarioIndex, 'questions', event.target.value.split('\n'))} /></label>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'switch'}>
        <div className="admin-section-heading">
          <div><span>16</span><h2>The Switch</h2></div>
          <p>Le jeu crée automatiquement les duels entre les deux crews.</p>
        </div>
        <div className="admin-switch-overview">
          <article><b>01</b><strong>Le sac</strong><span>L’initié voit si son sac contient {formatMoney(config.games.switch.points)} ou s’il est vide.</span></article>
          <article><b>02</b><strong>Le bluff</strong><span>Il dispose de {config.games.switch.bluffDurationMs / 1000} secondes pour convaincre son adversaire.</span></article>
          <article><b>03</b><strong>La décision</strong><span>Le décideur choisit de garder les sacs ou de les échanger.</span></article>
          <article><b>04</b><strong>Le gain</strong><span>Le joueur qui finit avec le sac plein rapporte {formatMoney(config.games.switch.points)} à son crew.</span></article>
        </div>
        <p className="admin-switch-note">Le temps de bluff, le nom du jeu et le gain se règlent dans « Temps et argent ».</p>
      </section>

      <section className="admin-section" hidden={activeSection !== 'fm'}>
        <div className="admin-section-heading">
          <div><span>17</span><h2>Pistes Vice FM</h2></div>
          <button className="primary-button admin-add-question" onClick={addFmRound} type="button"><Plus size={17} /> Ajouter une piste</button>
        </div>
        <div className="admin-fm-list">
          {config.games.fm.rounds.map((round: AdminConfig, roundIndex: number) => (
            <article className="admin-fm-card" key={round.id}>
              <div className="admin-question-toolbar">
                <strong>Piste {roundIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={roundIndex === 0} onClick={() => moveFmRound(roundIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={roundIndex === config.games.fm.rounds.length - 1} onClick={() => moveFmRound(roundIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateFmRound(roundIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.fm.rounds.length <= 1} onClick={() => removeFmRound(roundIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <div className="admin-fm-fields">
                <label><span>Mode</span><input maxLength={80} value={round.modeLabel} onChange={(event) => updateFmRound(roundIndex, 'modeLabel', event.target.value)} /></label>
                <label><span>Multiplicateur</span><select value={round.multiplier} onChange={(event) => updateFmRound(roundIndex, 'multiplier', Number(event.target.value))}><option value={1}>Gains normaux</option><option value={2}>Gains ×2</option></select></label>
                <label className="admin-wide-field"><span>Consigne</span><input maxLength={300} value={round.prompt} onChange={(event) => updateFmRound(roundIndex, 'prompt', event.target.value)} /></label>
                <label className="admin-wide-field"><span>Indice texte facultatif</span><input maxLength={500} value={round.clueText ?? ''} onChange={(event) => updateFmRound(roundIndex, 'clueText', event.target.value.trim() ? event.target.value : null)} /></label>
                <label><span>Titre</span><input maxLength={200} value={round.title} onChange={(event) => updateFmRound(roundIndex, 'title', event.target.value)} /></label>
                <label><span>Artiste</span><input maxLength={200} value={round.artist} onChange={(event) => updateFmRound(roundIndex, 'artist', event.target.value)} /></label>
                <label><span>Extrait à deviner</span><select value={round.audioUrl ?? ''} onChange={(event) => updateFmRound(roundIndex, 'audioUrl', event.target.value || null)}><option value="">Aucun son</option>{media.viceFm.map((path) => <option key={path} value={path}>{mediaLabel(path)}</option>)}</select></label>
                <label><span>Extrait de révélation</span><select value={round.revealAudioUrl ?? ''} onChange={(event) => updateFmRound(roundIndex, 'revealAudioUrl', event.target.value || null)}><option value="">Aucun son</option>{media.viceFm.map((path) => <option key={path} value={path}>{mediaLabel(path)}</option>)}</select></label>
                <label className="admin-wide-field"><span>Réponses acceptées</span><textarea defaultValue={round.acceptedAnswers.join('\n')} onBlur={(event) => updateFmRound(roundIndex, 'acceptedAnswers', parseAnswerLines(event.target.value))} /></label>
              </div>
              <div
                className="admin-media-row"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  const files = Array.from(event.dataTransfer.files).slice(0, 2)
                  void uploadFmClips(roundIndex, files.map((file, i) => ({ field: i === 0 ? 'audioUrl' : 'revealAudioUrl', file })))
                }}
              >
                <ClipSlot key={`a-${round.audioUrl ?? ''}`} busy={uploading} error={pictureErrors[`fm-${roundIndex}-audioUrl`]} label="Extrait à deviner" library={media.viceFm} name={round.audioUrl ? clipNames[round.audioUrl] : undefined} onPick={(path) => updateFmRound(roundIndex, 'audioUrl', path || null)} onUpload={(file) => void uploadFmClips(roundIndex, [{ field: 'audioUrl', file }])} src={round.audioUrl} />
                <ClipSlot key={`r-${round.revealAudioUrl ?? ''}`} busy={uploading} error={pictureErrors[`fm-${roundIndex}-revealAudioUrl`]} label="Extrait de révélation" library={media.viceFm} name={round.revealAudioUrl ? clipNames[round.revealAudioUrl] : undefined} onPick={(path) => updateFmRound(roundIndex, 'revealAudioUrl', path || null)} onUpload={(file) => void uploadFmClips(roundIndex, [{ field: 'revealAudioUrl', file }])} onRemove={() => updateFmRound(roundIndex, 'revealAudioUrl', null)} src={round.revealAudioUrl} />
                <p className="admin-media-hint">Glisse 2 MP3 sur la chanson : le 1er est l’extrait à deviner, le 2e la révélation.</p>
              </div>
              <div className="admin-fm-cover">
                {round.coverUrl
                  ? <img alt={`Pochette de la piste ${roundIndex + 1}`} height={96} src={round.coverUrl} width={96} />
                  : <span>Aucune pochette</span>}
                <div aria-label="Couleurs de la piste" style={{ display: 'grid', gap: 6 }}>
                  {round.palette ? (
                    <>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        {([['primary', 'Couleur principale'], ['secondary', 'Couleur secondaire'], ['text', 'Texte']] as const).map(([key, label]) => (
                          <label key={key} style={{ alignItems: 'center', display: 'flex', gap: 4 }}>
                            <span>{label}</span>
                            <input type="color" value={round.palette[key]} onChange={(event) => setFmColour(roundIndex, key, event.target.value)} />
                          </label>
                        ))}
                      </div>
                      <div style={{ background: `linear-gradient(135deg, ${round.palette.primary}, ${round.palette.secondary})`, borderRadius: 6, color: round.palette.text, fontWeight: 700, maxWidth: 220, padding: '8px 12px' }}>
                        {round.title || 'Titre de la chanson'}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {round.coverUrl && <button className="secondary-button" disabled={uploading} onClick={() => void resetFmPalette(roundIndex)} type="button">Reprendre les couleurs de la pochette</button>}
                        <button className="secondary-button" onClick={() => updateFmRound(roundIndex, 'palette', null)} type="button">Retirer les couleurs</button>
                      </div>
                    </>
                  ) : (
                    <button className="secondary-button" onClick={() => (round.coverUrl ? void resetFmPalette(roundIndex) : updateFmRound(roundIndex, 'palette', { primary: '#ff2d95', secondary: '#7a1fa2', text: '#ffffff' }))} type="button">
                      {round.coverUrl ? 'Reprendre les couleurs de la pochette' : 'Choisir les couleurs'}
                    </button>
                  )}
                </div>
                <label className="secondary-button">
                  {round.coverUrl ? 'Changer la pochette' : 'Importer une pochette'}
                  <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} hidden onChange={(event) => { void uploadFmCover(roundIndex, event.target.files?.[0]); event.target.value = '' }} type="file" />
                </label>
                {round.coverUrl && <button aria-label="Retirer la pochette" onClick={() => removeFmCover(roundIndex)} type="button"><Trash2 /></button>}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'media'}>
        <div className="admin-section-heading">
          <div><span>18</span><h2>Bibliothèque locale</h2></div>
          <p>Les fichiers restent sur ce Mac.</p>
        </div>
        <div className="admin-media-uploaders">
          <label className={`admin-upload-box ${uploading ? 'is-busy' : ''}`}>
            <ImageIcon aria-hidden="true" />
            <strong>Importer des portraits</strong>
            <span>Most Wanted et Vice Focus · 10 Mo maximum</span>
            <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} multiple onChange={(event) => { void uploadFiles('most-wanted', [...(event.target.files ?? [])]); event.target.value = '' }} type="file" />
            <b><Upload size={16} /> Choisir les fichiers</b>
          </label>
          <label className={`admin-upload-box ${uploading ? 'is-busy' : ''}`}>
            <ImageIcon aria-hidden="true" />
            <strong>Importer des produits</strong>
            <span>Photos Vice Price · 10 Mo maximum</span>
            <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading} multiple onChange={(event) => { void uploadFiles('vice-price', [...(event.target.files ?? [])]); event.target.value = '' }} type="file" />
            <b><Upload size={16} /> Choisir les fichiers</b>
          </label>
          <label className={`admin-upload-box ${uploading ? 'is-busy' : ''}`}>
            <Music aria-hidden="true" />
            <strong>Importer des sons</strong>
            <span>MP3, M4A, WAV ou AAC · 25 Mo maximum</span>
            <input accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/aac" disabled={uploading} multiple onChange={(event) => { void uploadFiles('vice-fm', [...(event.target.files ?? [])]); event.target.value = '' }} type="file" />
            <b><Upload size={16} /> Choisir les fichiers</b>
          </label>
        </div>
        {uploading && <p className="admin-upload-status">Import local en cours…</p>}
        <div className="admin-media-library">
          <details open>
            <summary>Images <span>{media.mostWanted.length}</span></summary>
            <div className="admin-media-images">
              {media.mostWanted.map((path) => (
                <article key={path}>
                  <img alt={mediaLabel(path)} src={path} />
                  <span title={mediaLabel(path)}>{mediaLabel(path)}</span>
                  {media.uploaded.includes(path) && <button aria-label="Supprimer" onClick={() => deleteMedia(path)} type="button"><Trash2 /></button>}
                </article>
              ))}
            </div>
          </details>
          <details open>
            <summary>Produits Vice Price <span>{media.vicePrice.length}</span></summary>
            <div className="admin-media-images">
              {media.vicePrice.map((path) => (
                <article key={path}>
                  <img alt={mediaLabel(path)} src={path} />
                  <span title={mediaLabel(path)}>{mediaLabel(path)}</span>
                  {media.uploaded.includes(path) && <button aria-label="Supprimer" onClick={() => deleteMedia(path)} type="button"><Trash2 /></button>}
                </article>
              ))}
            </div>
          </details>
          <details>
            <summary>Sons <span>{media.viceFm.length}</span></summary>
            <div className="admin-media-audio">
              {media.viceFm.map((path) => (
                <article key={path}>
                  <span title={mediaLabel(path)}>{mediaLabel(path)}</span>
                  <audio controls preload="none" src={path} />
                  {media.uploaded.includes(path) && <button aria-label="Supprimer" onClick={() => deleteMedia(path)} type="button"><Trash2 /></button>}
                </article>
              ))}
            </div>
          </details>
        </div>
      </section>

      <section className="admin-section" hidden={activeSection !== 'history'}>
        <div className="admin-section-heading">
          <div><span>19</span><h2>Versions sauvegardées</h2></div>
          <button className="secondary-button admin-history-refresh" onClick={refreshHistory} type="button"><History size={17} /> Actualiser</button>
        </div>
        {backups.length === 0 ? (
          <p className="admin-empty-history">Une version apparaîtra après la première sauvegarde.</p>
        ) : (
          <div className="admin-history-list">
            {backups.slice(0, 20).map((backup) => (
              <article key={backup.id}>
                <div><strong>Révision {backup.revision}</strong><span>{formatBackupDate(backup.savedAt)}</span></div>
                <button className="secondary-button" onClick={() => restoreBackup(backup)} type="button">Restaurer</button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="admin-section admin-advanced-section" hidden={activeSection !== 'advanced'}>
        <div className="admin-section-heading">
          <div><span>20</span><h2>Contenu avancé</h2></div>
          <p>Questions, réponses, manches, mots, images et pistes audio.</p>
        </div>
        <details>
          <summary><Settings2 size={18} /> Ouvrir l’éditeur JSON complet</summary>
          <p>Modifie les listes. Le serveur vérifiera chaque valeur.</p>
          <textarea spellCheck={false} value={jsonText} onChange={(event) => setJsonText(event.target.value)} />
          <button className="secondary-button" onClick={applyJson} type="button">Appliquer le JSON au brouillon</button>
        </details>
      </section>

      <footer className="admin-footer">
        <button className="danger-button" onClick={resetDefaults} type="button">
          <RotateCcw size={17} /> Restaurer la configuration d’origine
        </button>
        <p>Chaque sauvegarde crée une copie locale automatique.</p>
      </footer>
    </main>
  )
}

type CoverPalette = { primary: string; secondary: string; text: string }

// Draws the cover small and keeps its two most common colour buckets.
async function coverPalette(file: Blob): Promise<CoverPalette | null> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const size = 32
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(image, 0, 0, size, size)
    const pixels = context.getImageData(0, 0, size, size).data
    const buckets = new Map<number, { count: number; r: number; g: number; b: number }>()
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] < 128) continue
      const [r, g, b] = [pixels[index], pixels[index + 1], pixels[index + 2]]
      const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
      const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 }
      bucket.count += 1
      bucket.r += r
      bucket.g += g
      bucket.b += b
      buckets.set(key, bucket)
    }
    const colours = [...buckets.values()]
      .sort((left, right) => right.count - left.count)
      .map((bucket) => [bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count] as const)
    const primary = colours[0]
    if (!primary) return null
    const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const secondary = colours.find((colour) => distance(colour, primary) > 80)
      ?? primary.map((channel) => (luminance(primary) > 0.4 ? channel * 0.55 : channel + (255 - channel) * 0.45))
    return {
      primary: toHex(primary),
      secondary: toHex(secondary),
      text: luminance(primary) > 0.45 ? '#111111' : '#ffffff',
    }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

// WCAG relative luminance, 0 (black) to 1 (white).
function luminance(colour: readonly number[]): number {
  const [r, g, b] = colour.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function toHex(colour: readonly number[]): string {
  return `#${colour.map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, '0')).join('')}`
}

async function fileToBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const chunks: string[] = []
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(index, index + chunkSize)))
  }
  return btoa(chunks.join(''))
}

function formatBackupDate(timestamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp))
}

function configUsesMedia(config: AdminConfig, path: string): boolean {
  return config.games.price.rounds.some(
    (round: AdminConfig) => round.image === path,
  ) || config.games.wanted.rounds.some(
    (round: AdminConfig) => round.alteredImage === path || round.originalImage === path,
  ) || config.games.focus.rounds.some(
    (round: AdminConfig) => round.image === path,
  ) || config.games.fm.rounds.some(
    (round: AdminConfig) => round.audioUrl === path || round.revealAudioUrl === path || round.coverUrl === path,
  )
}

function formatClipLength(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

function ClipSlot(props: {
  label: string
  src: string | null | undefined
  name?: string
  library: string[]
  busy: boolean
  error?: string
  onUpload: (file: File) => void
  onPick: (path: string) => void
  onRemove?: () => void
}) {
  const { label, src, name, library, busy, error, onUpload, onPick, onRemove } = props
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [length, setLength] = useState<number | null>(null)
  return (
    <div
      className="admin-media-slot"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        const file = event.dataTransfer.files?.[0]
        if (file) onUpload(file)
      }}
    >
      <span className="admin-media-label">{label}</span>
      <div className="admin-media-clip">
        {src ? (
          <>
            <button aria-label={playing ? 'Pause' : 'Écouter'} onClick={() => { const el = audio.current; if (!el) return; if (el.paused) void el.play(); else el.pause() }} type="button">
              {playing ? <Pause /> : <Play />}
            </button>
            <span>{name ?? mediaLabel(src)}{length !== null ? ` · ${formatClipLength(length)}` : ''}</span>
            <audio onEnded={() => setPlaying(false)} onLoadedMetadata={(event) => setLength(event.currentTarget.duration)} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} preload="metadata" ref={audio} src={src} />
          </>
        ) : <span>Glisse un MP3 ici</span>}
      </div>
      <div className="admin-media-actions">
        <label className="secondary-button">
          {busy ? 'Import…' : src ? 'Remplacer' : 'Importer'}
          <input accept="audio/mpeg,.mp3" disabled={busy} hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.target.value = '' }} type="file" />
        </label>
        {src && onRemove && <button aria-label={`Retirer ${label.toLowerCase()}`} onClick={onRemove} type="button"><Trash2 /></button>}
      </div>
      {error && <p className="admin-media-error" role="alert">{error}</p>}
      <label className="admin-media-pick">
        <span>Choisir un fichier déjà importé</span>
        <select value={src ?? ''} onChange={(event) => onPick(event.target.value)}>
          <option value="">Aucun son</option>
          {src && !library.includes(src) && <option value={src}>{mediaLabel(src)}</option>}
          {library.map((path) => <option key={path} value={path}>{mediaLabel(path)}</option>)}
        </select>
      </label>
    </div>
  )
}

function mediaLabel(path: string): string {
  return path.split('/').at(-1) ?? path
}

function moveItem(items: unknown[], index: number, offset: -1 | 1) {
  const target = index + offset
  if (target < 0 || target >= items.length) return
  const [item] = items.splice(index, 1)
  items.splice(target, 0, item)
}

function parseLines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function parseAnswerLines(value: string): string[] {
  return value
    .split(/\n|,/)
    .map((answer) => answer.trim())
    .filter(Boolean)
}

function segmentDisplayName(config: AdminConfig, segment: string): string {
  const emojiTopic = segment.startsWith('emoji-') ? segment.slice(6) : null
  if (emojiTopic) {
    const topic = config.games.emoji.topics[emojiTopic]
    return `${config.games.emoji.name} · ${topic?.label ?? emojiTopic}`
  }
  const gameKey: Record<string, string> = {
    quiz: 'quiz',
    street: 'street',
    price: 'price',
    bar: 'bar',
    wanted: 'wanted',
    focus: 'focus',
    heist: 'heist',
    safe: 'safe',
    dye: 'dye',
    alibi: 'alibi',
    buyin: 'buyin',
    switch: 'switch',
    fm: 'fm',
  }
  return config.games[gameKey[segment]]?.name ?? segmentLabels[segment] ?? segment
}

function setAtPath(target: AdminConfig, path: string[], value: unknown) {
  let cursor = target
  for (const key of path.slice(0, -1)) cursor = cursor[key]
  cursor[path.at(-1)!] = value
}
