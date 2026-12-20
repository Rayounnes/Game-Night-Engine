// Checks the pure raid rules: which gaps qualify, the draw, who is caught. No server.
import assert from 'node:assert/strict'
import { drawRaidGaps, pickCaught, pickFastest, qualifyingGaps } from '../server/raids.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}
function seeded(seed) {
  let value = seed
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296
    return value / 4294967296
  }
}
const base = { accusationBefore: 'fm', voteAfter: ['street', 'focus'] }
const sequence = ['quiz', 'emoji-films', 'street', 'price', 'focus', 'wanted', 'buyin', 'heist', 'fm']

check('with no moles: not after the quiz, not before the finale, not where the Buy-In pays out', () => {
  // buyin is followed by heist: the payout is after heist. The last game (fm) has no gap.
  assert.deepEqual(qualifyingGaps({ ...base, sequence }, false), ['emoji-films', 'street', 'price', 'focus', 'wanted', 'buyin'])
})

check('with moles: a vote or the accusation takes the gap', () => {
  // street and focus have votes; wanted... buyin; heist is the game before fm: the accusation is due.
  assert.deepEqual(qualifyingGaps({ ...base, sequence }, true), ['emoji-films', 'price', 'wanted', 'buyin'])
})

check('no Buy-In in the show: nothing is excluded for a payout', () => {
  assert.deepEqual(qualifyingGaps({ ...base, sequence: ['quiz', 'street', 'price', 'fm'] }, false), ['street', 'price'])
})

check('the draw takes count gaps among those given, fewer when fewer qualify, none for 0', () => {
  const gaps = ['a', 'b', 'c', 'd']
  for (let seed = 1; seed < 30; seed += 1) {
    const drawn = drawRaidGaps(gaps, 3, seeded(seed))
    assert.equal(drawn.size, 3)
    for (const gap of drawn) assert.ok(gaps.includes(gap))
  }
  assert.equal(drawRaidGaps(['a', 'b'], 5, seeded(1)).size, 2)
  assert.equal(drawRaidGaps(gaps, 0, seeded(1)).size, 0)
  assert.equal(drawRaidGaps([], 3, seeded(1)).size, 0)
  const seen = new Set()
  for (let seed = 1; seed < 80; seed += 1) for (const gap of drawRaidGaps(gaps, 1, seeded(seed))) seen.add(gap)
  assert.equal(seen.size, 4, 'every gap can be drawn')
})

check('the slowest is caught; a player who never touched is slower than any who did', () => {
  assert.equal(pickCaught([{ id: 'a', at: 100 }, { id: 'b', at: 300 }, { id: 'c', at: 200 }]), 'b')
  for (let seed = 1; seed < 30; seed += 1) {
    const caught = pickCaught([{ id: 'a', at: 100 }, { id: 'b', at: null }, { id: 'c', at: 9_999 }, { id: 'd', at: null }], seeded(seed))
    assert.ok(caught === 'b' || caught === 'd', caught)
  }
  assert.equal(pickCaught([]), null)
})

check('the fastest is the first to touch, and nobody when nobody touched', () => {
  assert.equal(pickFastest([{ id: 'a', at: 100 }, { id: 'b', at: 50 }, { id: 'c', at: null }]), 'b')
  assert.equal(pickFastest([{ id: 'a', at: null }]), null)
})

console.log(`PASS: police raids (${passed} checks)`)
