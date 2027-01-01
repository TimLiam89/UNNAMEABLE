import { Encounter } from './encounter'
import { player, type Unit } from './state'

type Card = Pick<Unit, 'name' | 'type' | 'attack' | 'defense' | 'mind'>

export function preview(attacker: Card, defender?: Card) {
  const a = { ...attacker, tapped: false, pollution: 0 }
  const d = defender && { ...defender, tapped: false, pollution: 0 }
  const e = new Encounter([player([a]), player(d ? [d] : [])], [a])
  e.pair(d ? [[a, d]] : [])
  e.compensate()
  e.pass(0)
  e.pass(1)
  const { losses, changes } = e.finish()
  const defenderPollution = d ? changes.get(d) ?? 0 : 0
  return {
    attackerPollution: changes.get(a) ?? 0, defenderPollution,
    attackerLoss: losses[0], defenderLoss: losses[1],
    damage: losses[1] - defenderPollution,
  }
}
