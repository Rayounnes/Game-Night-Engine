// Checks the pure sound mapping: which cues play for a change of room state. No audio involved.
import assert from 'node:assert/strict'
import { activeLoops, activeTimer, cuesForChange, secondsLeft, timerCues } from '../src/sound/cues.ts'
import { emptyState } from '../src/useRoom.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}

let clock = 1_000
function base() {
  const state = structuredClone(emptyState)
  clock += 1_000
  state.updatedAt = clock
  state.serverNow = clock
  return state
}
function next(previous, change) {
  const state = structuredClone(previous)
  clock += 1_000
  state.updatedAt = clock
  state.serverNow = clock
  change(state)
  return state
}
function player(id, team, teamScore = 0) {
  return { id, nickname: id, avatar: 'sunset', connected: true, team, quizScore: 0, teamScore }
}

check('a page that loads mid-show gets no cues', () => {
  const midShow = next(base(), (s) => { s.focus.status = 'round'; s.focus.startedAt = 5; s.dyePack.status = 'live' })
  assert.deepEqual(cuesForChange(null, midShow), [])
  assert.deepEqual(cuesForChange(emptyState, midShow), [])
  assert.deepEqual(activeLoops(midShow), ['dye-tick'])
})

check('a player joining the lobby pops', () => {
  const before = base()
  const after = next(before, (s) => { s.players.push(player('a', null)) })
  assert.deepEqual(cuesForChange(before, after), ['pop'])
  const reconnect = next(after, (s) => { s.players[0].connected = false })
  assert.deepEqual(cuesForChange(after, reconnect), [])
})

check('a game intro gets the sting; the quiz only for its first question', () => {
  const before = base()
  assert.deepEqual(cuesForChange(before, next(before, (s) => { s.dyePack.status = 'transition' })), ['sting'])
  assert.deepEqual(cuesForChange(before, next(before, (s) => { s.quiz.status = 'transition'; s.quiz.questionIndex = 0 })), ['sting'])
  assert.deepEqual(cuesForChange(before, next(before, (s) => { s.quiz.status = 'transition'; s.quiz.questionIndex = 3 })), [])
})

check('a round opening gives the go blip, once', () => {
  const before = base()
  const open = next(before, (s) => { s.vicePrice.status = 'round'; s.vicePrice.startedAt = 5000 })
  assert.deepEqual(cuesForChange(before, open), ['go'])
  const sameRound = next(open, (s) => { s.vicePrice.answerCount = 2 })
  assert.deepEqual(cuesForChange(open, sameRound), [])
})

check('a free buzz gives the buzz; right gives the chime; wrong gives the siren', () => {
  const idle = base()
  const open = next(idle, (s) => { s.buzzer.status = 'open'; s.buzzer.context = 'free'; s.buzzer.runId = 'r' })
  const buzzed = next(open, (s) => { s.buzzer.status = 'buzzed'; s.buzzer.buzzedPlayerId = 'a' })
  assert.deepEqual(cuesForChange(open, buzzed), ['buzz'])
  const right = next(buzzed, (s) => { s.buzzer.status = 'correct'; s.buzzer.winnerPlayerId = 'a' })
  assert.ok(cuesForChange(buzzed, right).includes('chime'))
  const wrong = next(buzzed, (s) => { s.buzzer.status = 'open'; s.buzzer.buzzedPlayerId = null; s.buzzer.lockedPlayerIds = ['a'] })
  assert.deepEqual(cuesForChange(buzzed, wrong), ['siren'])
})

check('Street Scramble and Vice Focus: buzz, wrong, right', () => {
  for (const key of ['streetScramble', 'focus']) {
    const round = next(base(), (s) => { s[key].status = 'round'; s[key].startedAt = 10 })
    const buzzed = next(round, (s) => { s[key].status = 'buzzed'; s[key].buzzedPlayerId = 'a' })
    assert.deepEqual(cuesForChange(round, buzzed), ['buzz'])
    const wrong = next(buzzed, (s) => { s[key].status = 'round'; s[key].startedAt = 99; s[key].lockedPlayerIds = ['a'] })
    assert.deepEqual(cuesForChange(buzzed, wrong), ['siren'])
    const right = next(buzzed, (s) => { s[key].status = 'reveal'; s[key].correctPlayerId = 'a' })
    assert.ok(cuesForChange(buzzed, right).includes('chime'))
  }
})

check('Emoji Gang: buzz, then award (chime and cash) or deduct (siren and thud)', () => {
  const pre = next(base(), (s) => {
    s.players.push(player('a', 'pink', 0))
    s.emojiGang.status = 'clue'
    s.buzzer = { ...s.buzzer, status: 'open', context: 'emoji', runId: 'e' }
    s.emojiGang.startedAt = 10
  })
  const buzzed = next(pre, (s) => { s.buzzer.status = 'buzzed'; s.buzzer.buzzedPlayerId = 'a' })
  assert.deepEqual(cuesForChange(pre, buzzed), ['buzz'])
  const award = next(buzzed, (s) => {
    s.emojiGang.status = 'reveal'; s.buzzer.status = 'idle'
    s.emojiGang.results = [{ playerId: 'a', points: 50 }]; s.players[0].teamScore = 50
  })
  assert.deepEqual(cuesForChange(buzzed, award), ['chime', 'cash'])
  const deduct = next(buzzed, (s) => {
    s.buzzer.status = 'open'; s.buzzer.lockedPlayerIds = ['a']
    s.emojiGang.results = [{ playerId: 'a', points: -25 }]; s.players[0].teamScore = -25
  })
  assert.deepEqual(cuesForChange(buzzed, deduct), ['siren', 'thud'])
})

check('a crew total going up gives cash and down gives a thud; changing crew does not', () => {
  const before = next(base(), (s) => { s.players.push(player('a', 'pink', 100), player('b', 'cyan', 100)) })
  assert.deepEqual(cuesForChange(before, next(before, (s) => { s.players[0].teamScore = 250 })), ['cash'])
  assert.deepEqual(cuesForChange(before, next(before, (s) => { s.players[1].teamScore = 0 })), ['thud'])
  assert.deepEqual(cuesForChange(before, next(before, (s) => { s.players[0].team = 'cyan'; s.players[0].teamScore = 900 })), [])
})

check('time running out gives the flat buzzer; ticks start at tickFrom, the last three are higher', () => {
  assert.deepEqual(timerCues(0, 1, 10), ['buzzer'])
  assert.deepEqual(timerCues(0, 1, 0), ['buzzer'])
  assert.deepEqual(timerCues(10, 11, 10), ['tick'])
  assert.deepEqual(timerCues(4, 5, 10), ['tick'])
  assert.deepEqual(timerCues(3, 4, 10), ['tick-high'])
  assert.deepEqual(timerCues(1, 2, 10), ['tick-high'])
  assert.deepEqual(timerCues(11, 12, 10), [])
  assert.deepEqual(timerCues(5, 6, 0), [])
  assert.deepEqual(timerCues(5, 5, 10), [])
  assert.deepEqual(timerCues(5, null, 10), [], 'the first look at a clock is silent')
  assert.deepEqual(timerCues(0, null, 10), [])
  assert.deepEqual(timerCues(7, 3, 10), [], 'a clock does not tick backwards')
})

check('the countdown clock follows the server time', () => {
  const question = next(base(), (s) => { s.quiz.status = 'question'; s.quiz.runId = 'q'; s.quiz.startedAt = 10_000; s.quiz.durationMs = 20_000 })
  const timer = activeTimer(question)
  assert.equal(secondsLeft(timer, 10_000), 20)
  assert.equal(secondsLeft(timer, 29_100), 1)
  assert.equal(secondsLeft(timer, 40_000), 0)
  assert.equal(activeTimer(next(question, (s) => { s.quiz.status = 'reveal' })), null)
})

check('Dye Pack: one steady tick whatever the elapsed time, no countdown, boom explodes', () => {
  const ready = next(base(), (s) => { s.dyePack.status = 'ready'; s.dyePack.durationMs = 3000 })
  const live = next(ready, (s) => { s.dyePack.status = 'live' })
  const liveLater = next(live, (s) => { s.dyePack.passCount = 4; s.serverNow += 25_000; s.updatedAt += 25_000 })
  assert.deepEqual(activeLoops(live), ['dye-tick'])
  assert.deepEqual(activeLoops(liveLater), ['dye-tick'])
  assert.deepEqual(cuesForChange(ready, live), [])
  assert.deepEqual(cuesForChange(live, liveLater), [])
  assert.equal(activeTimer(live), null)
  assert.equal(activeTimer(liveLater), null)
  const boom = next(live, (s) => { s.dyePack.status = 'boom'; s.dyePack.boomTeam = 'pink' })
  assert.deepEqual(activeLoops(boom), [])
  assert.deepEqual(cuesForChange(live, boom), ['boom'])
})

check('Vice FM: no ticks, stings or blips over the song clip', () => {
  const idle = base()
  const round = next(idle, (s) => {
    s.viceFm.status = 'round'; s.viceFm.startedAt = 10; s.viceFm.durationMs = 60_000
    s.viceFm.round = { id: 'x', modeLabel: 'm', prompt: 'p', clueText: null, audioUrl: '/vice-fm/a.mp3', multiplier: 1 }
  })
  assert.equal(activeTimer(round), null)
  assert.deepEqual(cuesForChange(idle, round), [])
  const reveal = next(round, (s) => { s.viceFm.status = 'reveal'; s.viceFm.revealAudioUrl = '/vice-fm/b.mp3' })
  assert.deepEqual(cuesForChange(round, reveal), [])
  const transition = next(idle, (s) => { s.viceFm.status = 'transition' })
  assert.deepEqual(cuesForChange(idle, transition), ['sting'])
  const scoreboard = next(reveal, (s) => { s.viceFm.status = 'scoreboard' })
  assert.deepEqual(cuesForChange(reveal, scoreboard), [])
})

check('a reveal gets the reveal sting', () => {
  const round = next(base(), (s) => { s.mostWanted.status = 'round'; s.mostWanted.startedAt = 10 })
  assert.deepEqual(cuesForChange(round, next(round, (s) => { s.mostWanted.status = 'reveal' })), ['reveal'])
})

check('Safe Cracker: wrong code alarms, an opening safe clunks', () => {
  const round = next(base(), (s) => { s.safeCracker.status = 'round'; s.safeCracker.startedAt = 10 })
  assert.deepEqual(cuesForChange(round, next(round, (s) => { s.safeCracker.crews.pink.wrongAttempts = 1 })), ['alarm'])
  assert.deepEqual(cuesForChange(round, next(round, (s) => { s.safeCracker.crews.cyan.open = true })), ['clunk'])
})

check('The Alibi verdict: stamp then chime (match) or siren (mismatch)', () => {
  const compare = next(base(), (s) => { s.alibi.status = 'compare' })
  assert.deepEqual(cuesForChange(compare, next(compare, (s) => { s.alibi.status = 'verdict'; s.alibi.matched = true })), ['verdict-match'])
  assert.deepEqual(cuesForChange(compare, next(compare, (s) => { s.alibi.status = 'verdict'; s.alibi.matched = false })), ['verdict-mismatch'])
})

check('The Buy-In bets sealed: vault; The Switch decision: swell', () => {
  const betting = next(base(), (s) => { s.buyIn.status = 'betting'; s.buyIn.startedAt = 10 })
  assert.deepEqual(cuesForChange(betting, next(betting, (s) => { s.buyIn.status = 'sealed' })), ['vault'])
  const bluff = next(base(), (s) => { s.theSwitch.status = 'bluff'; s.theSwitch.startedAt = 10 })
  assert.deepEqual(cuesForChange(bluff, next(bluff, (s) => { s.theSwitch.status = 'decision' })), ['swell'])
})

check('Heist: a correct word chimes, a pass blips', () => {
  const turn = next(base(), (s) => { s.theHeist.status = 'turn'; s.theHeist.startedAt = 10 })
  assert.deepEqual(cuesForChange(turn, next(turn, (s) => { s.theHeist.wordOutcomes = ['correct'] })), ['chime'])
  assert.deepEqual(cuesForChange(turn, next(turn, (s) => { s.theHeist.wordOutcomes = ['passed'] })), ['skip'])
})

check('the finale: drum roll loop while ready, then the jingle at the winner', () => {
  const idle = base()
  const ready = next(idle, (s) => { s.finale.status = 'ready' })
  const winner = next(ready, (s) => { s.finale.status = 'winner'; s.finale.winnerTeam = 'pink' })
  assert.deepEqual(cuesForChange(idle, ready), [])
  assert.deepEqual(activeLoops(ready), ['drumroll'])
  assert.deepEqual(activeLoops(winner), [])
  assert.deepEqual(cuesForChange(ready, winner), ['jingle'])
})

check('at most two cues per change, the most important first', () => {
  const before = next(base(), (s) => { s.players.push(player('a', 'pink', 0)); s.focus.status = 'buzzed'; s.focus.buzzedPlayerId = 'a' })
  const after = next(before, (s) => {
    s.focus.status = 'reveal'; s.focus.correctPlayerId = 'a'; s.players[0].teamScore = 100
    s.players.push(player('new', null))
  })
  const cues = cuesForChange(before, after)
  assert.equal(cues.length, 2)
  assert.deepEqual(cues, ['chime', 'cash'])
  assert.equal(new Set(cues).size, cues.length)
})

check('dark ledger: a gain still plays cash; going dark and the reveal play nothing', () => {
  const lit = next(base(), (s) => { s.players.push(player('a', 'pink', 900), player('b', 'cyan', 400)) })
  // The server sends amounts relative to the moment it went dark: back to zero.
  const dark = next(lit, (s) => { s.ledger.dark = true; s.players[0].teamScore = 0; s.players[1].teamScore = 0 })
  assert.deepEqual(cuesForChange(lit, dark), [], 'going dark must not sound like a loss')
  const gain = next(dark, (s) => { s.players[0].teamScore = 150 })
  assert.deepEqual(cuesForChange(dark, gain), ['cash'])
  const loss = next(gain, (s) => { s.players[1].teamScore = -250 })
  assert.deepEqual(cuesForChange(gain, loss), ['thud'])
  const revealed = next(loss, (s) => { s.ledger.dark = false; s.players[0].teamScore = 1050; s.players[1].teamScore = 150 })
  assert.deepEqual(cuesForChange(loss, revealed), [], 'the reveal must not sound like a gain')
})

check('night in numbers: one cue per new tile; the take has the count-up cue', () => {
  const ready = next(base(), (s) => { s.finale.status = 'ready'; s.finale.steps = ['ready', 'numbers', 'take', 'winner'] })
  const numbers = next(ready, (s) => { s.finale.status = 'numbers' })
  assert.deepEqual(cuesForChange(ready, numbers), [])
  const tile = { id: 'a', label: 'x', who: 'y', kind: 'count', value: 1, detail: null }
  const first = next(numbers, (s) => { s.finale.numbers = [tile] })
  assert.deepEqual(cuesForChange(numbers, first), ['tile'])
  const second = next(first, (s) => { s.finale.numbers = [tile, { ...tile, id: 'b' }] })
  assert.deepEqual(cuesForChange(first, second), ['tile'])
  const take = next(second, (s) => { s.finale.status = 'take'; s.ledger.dark = false })
  assert.deepEqual(cuesForChange(second, take), ['count'])
  const winner = next(take, (s) => { s.finale.status = 'winner' })
  assert.deepEqual(cuesForChange(take, winner), ['jingle'])
  assert.deepEqual(activeLoops(numbers), [])
  assert.deepEqual(activeLoops(take), [])
})

check('moles: a Blackout hit cues the signal once; a mole reveal cues unmask; the bill moves money', () => {
  const round = next(base(), (s) => {
    s.mostWanted.status = 'round'; s.mostWanted.startedAt = 5000; s.mostWanted.roundIndex = 0
    s.players.push(player('a', 'pink', 0), player('b', 'cyan', 0))
  })
  const hit = next(round, (s) => { s.blackout = { team: 'pink', seconds: 3, segment: 'wanted', roundIndex: 0 } })
  assert.deepEqual(cuesForChange(round, hit), ['signal'])
  const later = next(hit, (s) => { s.mostWanted.answerCount = 3 })
  assert.deepEqual(cuesForChange(hit, later), [], 'the signal plays once')
  const over = next(later, (s) => { s.mostWanted.status = 'reveal' })
  assert.deepEqual(cuesForChange(later, over), ['reveal'], 'a hit of an old round is silent')
  const numbers = next(base(), (s) => { s.finale.status = 'numbers' })
  const molePink = next(numbers, (s) => { s.finale.status = 'molePink' })
  assert.deepEqual(cuesForChange(numbers, molePink), ['unmask'])
  const moleCyan = next(molePink, (s) => { s.finale.status = 'moleCyan' })
  assert.deepEqual(cuesForChange(molePink, moleCyan), [], 'the second reveal is not a second stinger')
  const bill = next(moleCyan, (s) => { s.finale.status = 'bill'; s.players.push(player('a', 'pink', 0), player('b', 'cyan', 0)) })
  const paid = next(bill, (s) => { s.players[0].teamScore = -500; s.players[1].teamScore = 500 })
  assert.deepEqual(cuesForChange(bill, paid), ['cash', 'thud'].sort((a, b) => ['cash', 'thud'].indexOf(a) - ['cash', 'thud'].indexOf(b)))
})

check('steps: a vote opening plays the stinger, sealing plays the vault, nothing else does', () => {
  const evidence = next(base(), (s) => { s.step = { kind: 'vote', phase: 'evidence', evidence: { pink: [], cyan: [] }, startedAt: null, durationMs: 30000, voted: { pink: { count: 0, of: 4 }, cyan: { count: 0, of: 4 } } } })
  const open = next(evidence, (s) => { s.step.phase = 'vote'; s.step.startedAt = 5000 })
  assert.deepEqual(cuesForChange(evidence, open), ['sting'])
  const counted = next(open, (s) => { s.step.voted.pink.count = 2 })
  assert.deepEqual(cuesForChange(open, counted), [], 'a ballot is silent')
  const sealed = next(counted, (s) => { s.step.phase = 'sealed' })
  assert.deepEqual(cuesForChange(counted, sealed), ['vault'])
  const done = next(sealed, (s) => { s.step = null })
  assert.deepEqual(cuesForChange(sealed, done), [])
})

check('crowd bets: the payout has the cash cue, the open window and an empty bet are silent', () => {
  const open = next(base(), (s) => { s.crowdBet = { ...s.crowdBet, kind: 'switch', phase: 'open', startedAt: 10, durationMs: 1000, of: 6 } })
  const counted = next(open, (s) => { s.crowdBet.placed = 3 })
  assert.deepEqual(cuesForChange(open, counted), [], 'a bet is silent')
  const closed = next(counted, (s) => { s.crowdBet.phase = 'closed' })
  assert.deepEqual(cuesForChange(counted, closed), [])
  const paid = next(closed, (s) => { s.crowdBet.phase = 'result'; s.crowdBet.result = { truth: 'insider', picks: [], delta: { pink: 0, cyan: 0 } } })
  assert.deepEqual(cuesForChange(closed, paid), ['cash'])
  const empty = next(closed, (s) => { s.crowdBet.kind = null; s.crowdBet.phase = 'idle' })
  assert.deepEqual(cuesForChange(closed, empty), [])
})

check('a raid: the siren when it is on, one thud at the result, nothing while it is due', () => {
  const step = (phase) => ({ kind: 'raid', phase, evidence: null, startedAt: 5, durationMs: 8000, voted: { pink: { count: 0, of: 4 }, cyan: { count: 0, of: 4 } } })
  const idle = next(base(), () => {})
  const on = next(idle, (s) => { s.step = step('on') })
  assert.deepEqual(cuesForChange(idle, on), ['siren'])
  const touched = next(on, (s) => { s.step.voted.pink.count = 2 })
  assert.deepEqual(cuesForChange(on, touched), [], 'a touch is silent')
  const result = next(touched, (s) => { s.step = step('result') })
  assert.deepEqual(cuesForChange(touched, result), ['thud'])
  assert.deepEqual(cuesForChange(result, next(result, (s) => { s.step = null })), [])
})

console.log(`PASS: sound mapping (${passed} checks)`)
