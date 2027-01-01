import { test, expect } from 'vitest'
import { clash } from '../src/engine/combat'
import { preview } from '../src/engine/preview'

test.each([
  ['T01', 5, 3, 0, 1, 2, 3],
  ['T02', 2, 4, 1, 0, 0, 0],
  ['T03', 3, 3, 1, 1, 0, 1],
  ['T04', 5, null, 0, 0, 5, 5],
] as const)('%s', (_, attack, defense, a, d, damage, loss) => {
  const expected = {
    attackerPollution: a, defenderPollution: d, damage,
    attackerLoss: a, defenderLoss: loss,
  }
  expect(clash(attack, defense)).toEqual(expected)
  const card = { name: '測試人物', type: '人物', attack, defense: defense ?? 0, mind: 3 }
  expect(preview(card, defense === null ? undefined : card)).toEqual(expected)
})
