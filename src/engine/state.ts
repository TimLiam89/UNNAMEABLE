export type Side = 0 | 1 // 0 為本回合主動方
export type Rule = 'allow' | 'deny'
export function permitted(base: boolean, rules: Rule[] = []) {
  return !rules.includes('deny') && (base || rules.includes('allow'))
}

export interface Unit {
  original?:string
  name: string
  type: string
  attack: number
  defense: number
  mind: number
  pollution: number
  tapped: boolean
  fresh?: boolean
  compensate?: Rule[]
  reflect?: Rule[]
}

export type Reaction = keyof typeof import('../data/tides').reactions
export function player(field: Unit[] = [], sin = 30, cognition = 0) {
  return { field, sin, cognition, hand: [] as string[], asylum: [] as (Unit | string)[], supports: [] as import('./match').ExtraCard[] }
}
export type Player = ReturnType<typeof player>
export type Players = [Player, Player]

export function outcome([a, b]: Players) {
  if (a.sin <= 0 && b.sin <= 0) return 'draw'
  if (a.sin <= 0) return 'defender'
  if (b.sin <= 0) return 'attacker'
  return null
}

export function leave(owner: Player, card: Unit) {
  const index = owner.field.indexOf(card)
  if (index < 0) throw Error('卡牌不在場上')
  owner.field.splice(index, 1)
  owner.asylum.push(card.original??{ ...card, pollution: 0, tapped: false, fresh: false })
}

export function lose(owner: Player, amount: number) {
  owner.sin = Math.max(0, owner.sin - amount)
}

export function pollute(owner: Player, card: Unit, count: number) {
  if (!owner.field.includes(card) || !Number.isInteger(count) || count < 0)
    throw Error('污染目標或數量無效')
  const actual = Math.min(count, card.mind - card.pollution)
  card.pollution += actual
  lose(owner, actual)
  if (card.pollution === card.mind) leave(owner, card)
  return actual
}

export function heal(owner: Player, amount: number, awakening: number) {
  const gain = Math.max(0, amount - Number(awakening >= 8))
  owner.sin = Math.min(30, owner.sin + gain)
}

// 呼叫端提供本次低語效果，依第 9 節明確指定完全甦醒的批次裁定。
export function whisper(players: Players, awakening: number,
  effect: (players: Players) => void, order: 'combined' | 'separate', afterDream?:()=>void) {
  if (outcome(players)) return awakening
  effect(players)
  if (outcome(players)) return awakening
  if (awakening >= 4) {lose(players[0], 1); afterDream?.()}
  if (order === 'separate' && outcome(players)) return awakening
  if (awakening >= 12) for (const p of players) lose(p, 3)
  return outcome(players) ? awakening : awakening + 1
}
