// Pure rules of the moles, part 2: who is accused, the verdict, and the money. No server involved.
import assert from 'node:assert/strict'
import { accusedOf, computeBill, dueStep, settleMole, verdictFor } from '../server/moles.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}

check('the accused is the player with strictly the most ballots', () => {
  const members = ['a', 'b', 'c', 'd']
  assert.equal(accusedOf([{ from: 'a', to: 'b' }, { from: 'c', to: 'b' }, { from: 'b', to: 'a' }], members), 'b')
  assert.equal(accusedOf([{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }], members), null, 'a tie is no arrest')
  assert.equal(accusedOf([], members), null, 'no ballot is no arrest')
  assert.equal(accusedOf([{ from: 'a', to: 'z' }], members), null, 'a ballot for somebody outside the crew counts for nothing')
})

check('verdicts: right, wrong, none, and none when the mole left', () => {
  assert.equal(verdictFor('m', 'm'), 'right')
  assert.equal(verdictFor('l', 'm'), 'wrong')
  assert.equal(verdictFor(null, 'm'), 'none')
  assert.equal(verdictFor('l', null), 'none', 'the mole left the room')
})

check('a step is due after the listed games, the accusation wins, nothing without moles or after the quiz', () => {
  const rules = { sequence: ['quiz', 'street', 'focus', 'wanted', 'fm'], accusationBefore: 'fm', voteAfter: ['street', 'focus'] }
  assert.equal(dueStep('street', 'focus', rules, true), 'vote')
  assert.equal(dueStep('focus', 'wanted', rules, true), 'vote')
  assert.equal(dueStep('wanted', 'fm', rules, true), 'accusation')
  assert.equal(dueStep('focus', 'fm', rules, true), 'accusation', 'only the accusation when both are due')
  assert.equal(dueStep('street', 'focus', rules, false), null)
  assert.equal(dueStep('quiz', 'street', rules, true), null)
  assert.equal(dueStep('wanted', undefined, rules, true), null)
})

const settlement = (hidIn, realCrew, moved) => ({ playerId: hidIn, hidIn, realCrew, doneCount: 0, bonus: false, moved })
const none = { pink: 'none', cyan: 'none' }
const noMission = { pink: false, cyan: false }
const sum = (bill) => bill.pink.net + bill.cyan.net

check('money: every row of the table, with exact amounts, and both crews always add up to zero', () => {
  // Contracts: from the crew the mole hid in to the mole's real crew.
  const contracts = computeBill([settlement('pink', 'cyan', 1000), settlement('cyan', 'pink', 500)], none, noMission, 1000, 500)
  assert.deepEqual(contracts.pink, { contracts: -500, accusation: 0, mission: 0, net: -500 })
  assert.deepEqual(contracts.cyan, { contracts: 500, accusation: 0, mission: 0, net: 500 })
  // A right accusation: from the mole's real crew to the crew that caught them.
  const right = computeBill([], { pink: 'right', cyan: 'none' }, noMission, 1000, 500)
  assert.deepEqual([right.pink.accusation, right.cyan.accusation], [1000, -1000])
  // Burned Agent done: part of it goes back to the mole's real crew.
  const burned = computeBill([], { pink: 'right', cyan: 'none' }, { pink: true, cyan: false }, 1000, 500)
  assert.deepEqual([burned.pink.mission, burned.cyan.mission, burned.pink.net, burned.cyan.net], [-500, 500, 500, -500])
  // A wrong accusation: from the accusing crew to the mole's real crew.
  const wrong = computeBill([], { pink: 'none', cyan: 'wrong' }, noMission, 1000, 500)
  assert.deepEqual([wrong.cyan.accusation, wrong.pink.accusation], [-1000, 1000])
  // Prove Yourself done: part of it comes back to the accusing crew.
  const prove = computeBill([], { pink: 'none', cyan: 'wrong' }, { pink: false, cyan: true }, 1000, 500)
  assert.deepEqual([prove.cyan.mission, prove.pink.mission, prove.cyan.net, prove.pink.net], [500, -500, -500, 500])
  // No arrest: nothing moves, even when a mission flag is set.
  const nothing = computeBill([], none, { pink: true, cyan: true }, 1000, 500)
  assert.deepEqual(nothing.pink, { contracts: 0, accusation: 0, mission: 0, net: 0 })
  // Everything at once.
  const all = computeBill([settlement('pink', 'cyan', 2000)], { pink: 'right', cyan: 'wrong' }, { pink: true, cyan: true }, 1000, 500)
  assert.equal(sum(all), 0)
  assert.deepEqual(all.pink, { contracts: -2000, accusation: 2000, mission: -500 + -500, net: -1000 })
})

check('a contract settlement is unchanged by part 2', () => {
  const record = { playerId: 'm', hidIn: 'pink', realCrew: 'cyan', blackout: { state: 'ready', evidence: null }, locked: false, jobs: [1, 2, 3].map((n) => ({ done: true, id: String(n) })) }
  assert.equal(settleMole(record, 500, 500).moved, 2000)
})

console.log(`PASS: mole rules (${passed} checks)`)
