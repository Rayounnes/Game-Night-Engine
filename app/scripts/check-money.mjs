// Checks the money formatter: one point is $100, and no crew amount prints as points.
import assert from 'node:assert/strict'
import { crewTotalLabel, formatMoney, formatMoneyClimbing, formatMoneyDelta, pointsToThousands, thousandsToPoints } from '../src/money.ts'
import { emptyState } from '../src/useRoom.ts'

let passed = 0
function check(label, run) {
  run()
  passed += 1
  console.log(`✓ ${label}`)
}

check('the brief examples', () => {
  assert.equal(formatMoney(500), '$50K')
  assert.equal(formatMoney(150), '$15K')
  assert.equal(formatMoney(25), '$2.5K')
  assert.equal(formatMoney(12_000), '$1.2M')
  assert.equal(formatMoney(-250), '−$25K')
})

check('zero, small amounts and rounding', () => {
  assert.equal(formatMoney(0), '$0')
  assert.equal(formatMoney(-0), '$0')
  assert.equal(formatMoney(1), '$100')
  assert.equal(formatMoney(9), '$900')
  assert.equal(formatMoney(10), '$1K')
  assert.equal(formatMoney(12), '$1.2K')
  assert.equal(formatMoney(999), '$99.9K')
  assert.equal(formatMoney(10_000), '$1M')
  assert.equal(formatMoney(12_345), '$1.235M')
  assert.equal(formatMoney(1250), '$125K')
  assert.equal(formatMoney(0.4), '$0')
})

check('millions keep the thousands, so two close totals never read the same', () => {
  assert.equal(formatMoney(12_750), '$1.275M')
  assert.equal(formatMoney(12_400), '$1.24M')
  assert.equal(formatMoney(11_600), '$1.16M')
  assert.notEqual(formatMoney(12_400), formatMoney(11_600))
  assert.equal(formatMoney(9_999), '$999.9K')
  assert.equal(formatMoney(10_001), '$1M')
  assert.equal(formatMoney(-12_750), '−$1.275M')
})

check('a climbing total keeps one width per range and never overshoots', () => {
  assert.equal(formatMoneyClimbing(0), '$0')
  assert.equal(formatMoneyClimbing(9), '$0')
  assert.equal(formatMoneyClimbing(449), '$44K')
  assert.equal(formatMoneyClimbing(450), '$45K')
  assert.equal(formatMoneyClimbing(5_119), '$511K')
  assert.equal(formatMoneyClimbing(10_000), '$1.00M')
  assert.equal(formatMoneyClimbing(12_749), '$1.27M')
  assert.equal(formatMoneyClimbing(-449), '−$44K')
  for (const points of [1, 37, 449, 5_119, 9_999, 12_749]) {
    const climbing = formatMoneyClimbing(points)
    assert.match(climbing, /^\$\d+K$|^\$\d+\.\d\dM$|^\$0$/, climbing)
  }
})

check('gains and losses carry their sign', () => {
  assert.equal(formatMoneyDelta(125), '+$12.5K')
  assert.equal(formatMoneyDelta(-1000), '−$100K')
  assert.equal(formatMoneyDelta(0), '$0')
  assert.equal(formatMoneyDelta(50), '+$5K')
})

check('no amount ever prints as points, and long ones stay short', () => {
  for (const points of [-50_000, -1000, -25, 0, 1, 25, 150, 500, 1000, 12_000, 99_999, 1_000_000]) {
    for (const text of [formatMoney(points), formatMoneyDelta(points)]) {
      assert.match(text, /^[+−]?\$\d+(\.\d{1,3})?[KM]?$/, text)
      assert.ok(!/pts|points/i.test(text), text)
      assert.ok(text.length <= 9, `${text} is too long for a phone`)
    }
  }
})

check('admin thousands convert both ways', () => {
  assert.equal(pointsToThousands(500), 50)
  assert.equal(pointsToThousands(25), 2.5)
  assert.equal(thousandsToPoints(50), 500)
  assert.equal(thousandsToPoints(2.5), 25)
  assert.equal(thousandsToPoints(pointsToThousands(175)), 175)
})

check('crew totals read Heist Fund until The Heist is finished, Final Take after', () => {
  const state = structuredClone(emptyState)
  state.settings.sequence = ['quiz', 'heist', 'dye', 'fm']
  state.showFlow.currentIndex = 0
  assert.equal(crewTotalLabel(state), 'Heist Fund')
  state.showFlow.currentIndex = 1
  assert.equal(crewTotalLabel(state), 'Heist Fund')
  state.theHeist.completed = true
  assert.equal(crewTotalLabel(state), 'Final Take')
  state.theHeist.completed = false
  state.theHeist.status = 'scoreboard'
  assert.equal(crewTotalLabel(state), 'Final Take', 'the Heist scoreboard already shows the take')
  state.theHeist.status = 'turn'
  assert.equal(crewTotalLabel(state), 'Heist Fund')
  state.showFlow.currentIndex = 2
  assert.equal(crewTotalLabel(state), 'Final Take')
  state.settings.labels.take = 'Butin'
  assert.equal(crewTotalLabel(state), 'Butin')
})

check('without The Heist the fund runs until the finale', () => {
  const state = structuredClone(emptyState)
  state.settings.sequence = ['quiz', 'dye', 'fm']
  state.showFlow.currentIndex = 2
  assert.equal(crewTotalLabel(state), 'Heist Fund')
  state.finale.status = 'ready'
  assert.equal(crewTotalLabel(state), 'Final Take')
})

console.log(`PASS: money formatter (${passed} checks)`)
