import {collapse} from '../data/madness'
import { clash } from './combat'
import {accepts,isReaction,reactions} from '../data/tides'
import { heal, leave, lose, outcome, permitted } from './state'
import type { Players, Reaction, Rule, Side, Unit } from './state'

type Phase = 'pairing' | 'compensation' | 'reaction' | 'resolving' | 'ready' | 'done' | 'over'
type Entry = { side: Side, card: Reaction, target: Unit }
type Options = {
  madness?:boolean
  fullIntercept?:boolean
  awakening?: number
  window?: Rule[]
  missingBlocker?: 'direct' | 'cancel'
  missingAttacker?: 'cancel'
}
type Reflection = { unit: Unit, timing: 'declare' | 'afterCombat' }

// 每次精神交鋒建立一個實例。場上每張卡以獨立物件識別。
export class Encounter {
  private phase: Phase = 'pairing'
  private priority: Side = 0
  private passed = false
  private stack: Entry[] = []
  private modifiers = new Map<Unit, { attack: number, defense: number }>()
  private pairs = new Map<Unit, Unit>()
  private attacks: Unit[]
  private pending?: Unit
  private delayed?: Unit
  readonly flips:Unit[]=[]

  constructor(readonly players: Players, attacks: Unit[],
    private options: Options = {}, reflection?: Reflection) {
    const active = players[0]
    const declarations = reflection ? [...attacks, reflection.unit] : attacks
    if (outcome(players) || new Set(declarations).size !== declarations.length ||
        declarations.some(c => !active.field.includes(c) || c.tapped || c.fresh))
      throw Error('宣告無效')
    if (reflection) {
      const c = reflection.unit
      if (!permitted(c.type === '人物', c.reflect) || c.defense < 2)
        throw Error('不可自省')
      if (reflection.timing === 'declare') this.restore(c)
      else this.pending = c
    }
    this.attacks = [...attacks]
    for (const c of declarations) c.tapped = true
    if (!attacks.length) this.openWindow()
  }

  get stage() { return outcome(this.players) ? 'over' : this.phase }
  get turn() { return this.stage === 'reaction' ? this.priority : null }

  private require(phase: Phase) {
    if (this.stage !== phase) throw Error('目前階段不可執行')
  }

  private restore(c: Unit) {
    heal(this.players[0], Math.floor(this.stats(c).defense / 2), this.options.awakening ?? 0)
  }

  pair(pairs: [Unit, Unit][]) {
    this.require('pairing')
    const next = new Map(pairs)
    if (next.size !== pairs.length || new Set(next.values()).size !== pairs.length ||
        pairs.some(([a, d]) => !this.attacks.includes(a) ||
          !this.players[1].field.includes(d) || d.tapped))
      throw Error('防守配對無效')
    this.pairs = next
    for (const d of next.values()) d.tapped = true
    this.phase = 'compensation'
  }

  compensate(c?: Unit) {
    this.require('compensation')
    if (c) {
      if (![...this.pairs.values()].includes(c) || !permitted(c.type === '人物', c.compensate))
        throw Error('不可代償')
      c.pollution++
      lose(this.players[1], 1)
      if (outcome(this.players)) return
      if (c.pollution === c.mind) this.delayed = c
      this.boost(c, 'defense', 3)
    }
    this.openWindow()
  }

  private openWindow() {
    this.phase = permitted(this.attacks.length > 0, this.options.window) ? 'reaction' : 'ready'
  }

  private boost(c: Unit, key: 'attack' | 'defense', amount: number) {
    const m = this.modifiers.get(c) ?? { attack: 0, defense: 0 }
    m[key] += amount
    this.modifiers.set(c, m)
  }

  stats(c: Unit) {
    const m = this.modifiers.get(c)
    return { attack: c.attack + (m?.attack ?? 0), defense: c.defense + (m?.defense ?? 0) }
  }

  private checkTurn(side: Side) {
    this.require('reaction')
    if (this.priority !== side) throw Error('尚未取得反應權')
  }

  play(side: Side, card: Reaction, target: Unit) {
    this.checkTurn(side)
    const p = this.players[side]
    const index = p.hand.indexOf(card)
    if (!isReaction(card) || index < 0 || p.cognition < reactions[card].cost ||
      !p.field.includes(target) || !accepts(card,target)) throw Error('反應無效')
    p.hand.splice(index, 1)
    p.cognition-=reactions[card].cost
    this.stack.push({ side, card, target })
    this.passed = false
    this.priority = side === 0 ? 1 : 0
  }

  pass(side: Side) {
    this.checkTurn(side)
    if (this.passed) this.phase = this.stack.length ? 'resolving' : 'ready'
    this.passed = true
    this.priority = side === 0 ? 1 : 0
  }

  resolveNext() {
    this.require('resolving')
    const entry = this.stack.pop()!
    const { side, card, target } = entry
    const p = this.players[side]
    const applied = p.field.includes(target)
    if (applied) this.boost(target,reactions[card].stat,reactions[card].amount)
    p.asylum.push(card)
    if (!this.stack.length) this.phase = 'ready'
    return { ...entry, applied }
  }

  forecast(a:Unit,d?:Unit){
    const value=(unit:Unit,stat:'attack'|'defense')=>this.stack.reduce((v,e)=>{
      const r=reactions[e.card]
      return v+(e.target===unit&&r.stat===stat?r.amount:0)
    },this.stats(unit)[stat])
    const attack=value(a,'attack'), defense=d?value(d,'defense'):null
    const r=clash(attack,defense,this.options.fullIntercept)
    return {attack,defense,damage:r.damage,
      counter:Math.min(r.attackerPollution,a.mind-a.pollution),
      taint:d?Math.min(r.defenderPollution,d.mind-d.pollution):0}
  }

  finish() {
    this.require('ready')
    const [active, defending] = this.players
    const losses = [0, 0]
    const changes = new Map<Unit, number>()
    const add = (side: Side, card: Unit, amount: number) => {
      const actual = Math.min(amount, card.mind - card.pollution)
      changes.set(card, actual)
      if(!this.options.fullIntercept)losses[side] += actual
    }
    for (const a of this.attacks) {
      if (!active.field.includes(a)) {
        if (!this.options.missingAttacker) throw Error('須指定進攻卡離場裁定')
        continue
      }
      let d = this.pairs.get(a)
      if (d && !defending.field.includes(d)) {
        if (!this.options.missingBlocker) throw Error('須指定防守卡離場裁定')
        if (this.options.missingBlocker === 'cancel') continue
        d = undefined
      }
      const r = this.forecast(a,d)
      add(0, a, r.counter)
      if (d) add(1, d, r.taint)
      losses[1] += r.damage
    }
    // 所有配對先算完，再一次更新，避免途中判勝。
    for (const [card, amount] of changes) card.pollution += amount
    this.players.forEach((p, i) => lose(p, losses[i]))
    const result = outcome(this.players)
    for (const p of this.players) {
      for (const c of [...p.field]) {
        if (c === this.delayed || c.pollution >= c.mind) {
          if(this.options.madness&&collapse(c))this.flips.push(c)
          else leave(p,c)
        }
      }
    }
    if (!result && this.pending && active.field.includes(this.pending)) this.restore(this.pending)
    this.modifiers.clear()
    this.phase = 'done'
    return { losses, changes, result }
  }
}
