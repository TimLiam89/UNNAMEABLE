import {forced} from '../data/madness'
import {allUnits as cards,entry,reactions} from '../data/tides'
import { Encounter } from './encounter'
import {locations,clueGoal,revealCost,ritualGoal,type Site} from '../data/locations'
import { heal, lose, outcome, player, whisper } from './state'
import type { Players, Side, Unit, Reaction } from './state'

type Pair<T> = [T, T]
type Phase = '清醒' | '抽牌' | '活動' | '交鋒' | '結束' | '低語' | '終局'
type Effect = (players: Players, awakening: number) => void
export type Whisper = { name: string, effect: Effect }
export type ExtraCard = {
  name: string
  type: '事件' | '儀式' | '遺物'
  cost: number
  sinCost?: number
  effect?: Effect
  complete?: Effect
  delay?: number
  accelerateAt?:number
  accelerated?:boolean
  draw?: number
  completeDraw?: number
  bonus?: number
  onWake?: Effect
}
export type Settings = {
  decks: Pair<string[]>
  whispers: Whisper[]
  contacts: Pair<'亞瑟' | '伊萊亞斯'>
  first: Side | 'random'
  order: 'fixed' | 'shuffle'
  random?: () => number
  extra?: ExtraCard[]
  rules: {
    secondBonus?: boolean
    fullIntercept?: boolean
    exploration?: boolean
    madness?:boolean
    secondCognition: number
    extraCognition: 'capped' | 'uncapped'
    reflection: 'declare' | 'afterCombat'
    god: 'combined' | 'separate'
    emptyDraw: number
    recycle: boolean
    redraw: boolean
  }
  // 呼叫端負責排列同時觸發的效果。
  hooks?: Partial<Record<'start' | 'end' | 'cleanup', Effect[]>>
}
type Log = { turn: number, seat: Side, phase: Phase, action: string, sin: number[], awakening: number }

function seat(deck: string[], cognition: number) {
  return { ...player([],30,cognition), deck, clues:0, rituals:0, searched:false, turns: 0, limit: 0,
    paid: false }
}
function other(s: Side): Side { return s === 0 ? 1 : 0 }
function indices(input: number[], size: number) {
  if (new Set(input).size !== input.length ||
      input.some(i => !Number.isInteger(i) || i < 0 || i >= size)) throw Error('手牌位置無效')
  return [...input].sort((a,b) => b-a)
}

export class Match {
  readonly seats: Pair<ReturnType<typeof seat>>
  readonly history: Log[] = []
  readonly resolved: Whisper[] = []
  private sites:Site[]=[]
  private objective?:'揭露真相'|'禁忌儀式'
  get places(){return this.sites.slice(0,3)}
  get victory(){return this.objective??(this.winner==='draw'?'雙雙沉淪':this.winner!==null?'精神崩潰':null)}
  private pile: Whisper[]
  private battle?: Encounter
  private current: Phase = '清醒'
  private active: Side
  private number = 1
  private level = 0
  private viewed?: string
  private redrawn = new Set<Side>()

  constructor(private config: Settings) {
    const r = config.rules
    if (![r.secondCognition,r.emptyDraw].every(n => Number.isInteger(n) && n >= 0))
      throw Error('測試裁定數值無效')
    const names = new Set([...cards.map(c=>c.name),...Object.keys(reactions)])
    for (const c of config.extra ?? []) {
      if (names.has(c.name) || ![c.cost,c.sinCost ?? 0].every(n=>Number.isInteger(n) && n>=0))
        throw Error('擴充卡資料無效')
      names.add(c.name)
    }
    for (const deck of config.decks) {
      if (deck.length !== 40 || deck.some(n => !names.has(n) || deck.filter(x=>x===n).length > 3))
        throw Error('牌組須為 40 張已定義的牌，同名最多 3 張')
    }
    if (!config.whispers.length) throw Error('需要低語牌庫')
    this.active = config.first === 'random' ? (this.random() < .5 ? 0 : 1) : config.first
    const make = (s: Side) => seat(this.ordered(config.decks[s]), s===this.active ? 0 : r.secondCognition)
    this.seats = [make(0),make(1)]
    this.pile = this.ordered(config.whispers)
    for (const p of this.seats) p.hand.push(...p.deck.splice(0,5))
    if(r.exploration)this.sites=this.ordered([...locations])
    this.log('開局')
  }

  private random() { return (this.config.random ?? Math.random)() }
  private ordered<T>(source: T[]) {
    const copy = [...source]
    if (this.config.order === 'shuffle') {
      for (let i=copy.length-1;i>0;i--) {
        const j = Math.floor(this.random()*(i+1))
        ;[copy[i],copy[j]] = [copy[j],copy[i]]
      }
    }
    return copy
  }

  get fullIntercept(){return this.config.rules.fullIntercept===true}
  get turn() { return this.number }
  get awakening() { return this.level }
  get actor() { return this.active }
  get phase() { return this.current }
  get stage() { return this.battle?.stage }
  get priority() {
    const local = this.battle?.turn
    return local == null ? null : local === 0 ? this.active : other(this.active)
  }
  get winner() {
    const result = outcome(this.seats)
    if (result === 'attacker') return 0
    if (result === 'defender') return 1
    return result??(this.objective?this.active:null)
  }
  private get me() { return this.seats[this.active] }
  private get local(): Players { return [this.me,this.seats[other(this.active)]] }
  private log(action: string, sin=this.seats.map(p=>p.sin)) {
    this.history.push({turn:this.turn, seat:this.actor, phase:this.phase, action,
      sin, awakening:this.level})
  }
  private require(phase: Phase) {
    if (this.current !== phase || this.winner !== null) throw Error('目前階段不可執行')
  }
  private advance(action: string, next: Phase) {
    this.log(action)
    if (this.winner !== null) {
      this.current = '終局'
      this.log(this.winner === 'draw' ? '平手' : '座位 ' + this.winner + ' 勝利')
    } else this.current = next
  }
  private hooks(key: 'start'|'end'|'cleanup') {
    for (const effect of this.config.hooks?.[key] ?? []) {
      if (this.winner !== null) break
      effect(this.local,this.level)
    }
  }

  redraw(s: Side, positions: number[]) {
    this.require('清醒')
    if (this.turn !== 1 || !this.config.rules.redraw || this.redrawn.has(s)) throw Error('不可換牌')
    const p = this.seats[s]
    const returned = indices(positions,5).map(i=>p.hand.splice(i,1)[0])
    p.hand.push(...p.deck.splice(0,returned.length))
    p.deck = this.ordered([...p.deck,...returned])
    this.redrawn.add(s)
    this.log('座位 ' + s + ' 換牌 ' + returned.length)
  }

  private refill() {
    if (!this.pile.length) {
      if (!this.config.rules.recycle) throw Error('低語耗盡，需另行裁定')
      this.pile = this.ordered(this.resolved.splice(0))
    }
  }
  peek(s: Side) { return s === this.active && this.phase !== '終局' ? this.viewed : undefined }
  private madnessWake(c:Unit){
    const [p,q]=this.local
    const clue=()=>{this.me.clues=Math.min(clueGoal,this.me.clues+1)}
    switch(c.original){
      case '報社記者':clue();lose(p,1);break
      case '精神科醫師':
        for(const unit of p.field)if(unit!==c)unit.pollution=Math.max(0,unit.pollution-1)
        lose(p,1);break
      case '大學教授':lose(p,1);this.drawExtra(1);break
      case '神祕學調查員':p.cognition+=2;lose(p,2);break
      case '狂熱信徒':lose(p,1);lose(q,1);break
      case '深海祭司':{
        const ritual=p.supports.find(x=>x.type==='儀式')
        if(!ritual?.delay||ritual.delay<2)return
        ritual.delay--;lose(p,1);break
      }
      case '守燈人':lose(q,1);heal(p,1,this.level);break
      case '密考學者':
        if(!p.supports.some(x=>x.type==='儀式'))return
        clue();p.cognition++;break
      case '沉船潛水員':
        if(this.seats[other(this.actor)].clues<6)return
        lose(q,2);break
      default:return
    }
    this.log('瘋狂能力 · '+c.name)
  }
  wake() {
    this.require('清醒')
    const arthur = this.config.contacts[this.actor] === '亞瑟'
    if (arthur) this.refill()
    this.viewed = arthur ? this.pile[0].name : undefined
    for (const p of this.seats) p.paid = false
    const p = this.me
    p.searched=false
    p.limit = Math.min(++p.turns,8)
    p.cognition = p.limit
    if(this.config.rules.secondBonus && (this.turn===2 || this.turn===6)){
      p.cognition++
      this.log('後攻補償 +1 認知')
    }
    for (const c of p.field) { c.tapped = false; c.fresh = false }
    for(const c of p.field){
      if(c.original)this.madnessWake(c)
      if(this.winner!==null)return this.advance('瘋狂結算','終局')
    }
    for(const card of [...p.supports]){
      if(this.winner!==null) break
      if(card.delay!==undefined){
        if(--card.delay<=0) this.complete(p.supports.indexOf(card))
      }else if(card.onWake||card.bonus){
        if(card.bonus && this.config.rules.extraCognition==='uncapped')p.cognition+=card.bonus
        card.onWake?.(this.local,this.level)
        this.log('遺物 '+card.name)
      }
    }
    if(this.objective)return this.advance('禁忌儀式完成','終局')
    this.hooks('start')
    this.advance('清醒','抽牌')
  }
  draw() {
    this.require('抽牌')
    if (this.turn === 1) return this.advance('先攻跳抽','活動')
    const name = this.me.deck.shift()
    if (name !== undefined) this.me.hand.push(name)
    else lose(this.me,this.config.rules.emptyDraw)
    this.advance(name === undefined ? '空抽' : '抽牌','活動')
  }

  private drawExtra(count=0){
    for(let i=0;i<count && this.winner===null;i++){
      const name=this.me.deck.shift()
      if(name===undefined){
        lose(this.me,this.config.rules.emptyDraw)
        if(this.fullIntercept)this.log('額外抽牌・牌庫耗盡')
      }
      else this.me.hand.push(name)
    }
  }
  canSearch(c:Unit,site:Site){
    return this.phase==='活動'&&this.winner===null&&!this.me.searched&&this.places.includes(site)
      &&this.me.field.includes(c)&&!c.tapped&&!c.fresh&&c.defense>=site.need&&this.me.sin>site.cost&&this.me.cognition>=1
  }
  investigate(c:Unit,site:Site){
    if(!this.canSearch(c,site))throw Error('無法調查此地點')
    const p=this.me
    p.cognition--
    p.searched=true
    c.tapped=true
    const gain=Math.min(site.clues,clueGoal-p.clues)
    p.clues+=gain
    this.sites.splice(this.sites.indexOf(site),1)
    this.sites.push(site)
    lose(p,site.cost)
    let effect:string=site.effect
    switch(site.effect){
      case '抽 1 張':this.drawExtra(1);break
      case '恢復 2 SIN':{
        const before=p.sin
        heal(p,2,this.level)
        effect='恢復 '+(p.sin-before)+' SIN'
        break
      }
      case '調查者淨化 1':
        if(c.pollution)c.pollution--
        else effect='無污染'
        break
      case '搜尋首張儀式':{
        const i=p.deck.findIndex(n=>this.config.extra?.some(x=>x.name===n&&x.type==='儀式'))
        if(i>=0)p.hand.push(...p.deck.splice(i,1))
        else effect='牌庫沒有儀式'
      }
    }
    this.advance('調查 '+c.name+' → '+site.name+'，線索 +'+gain+'，'+effect,'活動')
  }
  get canReveal(){
    return !!this.config.rules.exploration&&this.phase==='活動'&&this.winner===null
      &&this.me.clues>=clueGoal&&this.me.cognition>=revealCost
  }
  revealTruth(){
    if(!this.canReveal)throw Error('尚未符合揭露條件')
    this.me.cognition-=revealCost
    this.objective='揭露真相'
    this.advance('消耗 2 認知，揭露真相','終局')
  }
  play(name: string) {
    this.require('活動')
    const p = this.me
    const i = p.hand.indexOf(name)
    const unit = cards.find(c=>c.name===name)
    const extra = this.config.extra?.find(c=>c.name===name)
    const cost = unit?.cost ?? extra?.cost
    const sin = extra?.sinCost ?? 0
    if (i<0 || cost === undefined || cost>p.cognition || sin>p.sin) throw Error('卡牌或費用無效')
    if (unit && p.field.length>=5) throw Error('人物與異常已滿')
    if (extra && extra.type!=='事件' && p.supports.length>=3) throw Error('儀式與遺物已滿')
    p.hand.splice(i,1)
    p.cognition -= cost
    if (sin) {
      lose(p,sin)
      if (!p.sin) return this.advance(name+' 支付 SIN 致死','活動')
      if(this.fullIntercept)this.log(name+'・支付費用')
      if (!p.paid && this.config.contacts[this.actor]==='伊萊亞斯') {
        if (this.config.rules.extraCognition==='uncapped' || p.cognition<p.limit) p.cognition++
      }
      p.paid = true
    }
    if (unit) {
      const c={...unit,tapped:false,fresh:true,pollution:0}
      p.field.push(c)
      entry[name]?.run(this.local,this.level,c)
    }
    if (extra) {
      if (extra.type==='事件') p.asylum.push(name)
      else {
        const placed={...extra}
        const clues=this.seats[other(this.actor)].clues
        if(placed.accelerateAt!==undefined&&clues>=placed.accelerateAt&&placed.delay===2){
          placed.delay=1
          placed.accelerated=true
        }
        p.supports.push(placed)
        if(placed.accelerated)this.log('血潮加速 · 對手 '+clues+' 線索 · 倒數 2 → 1')
      }
      extra.effect?.(this.local,this.level)
      this.drawExtra(extra.draw)
    }
    this.advance('打出 '+name,'活動')
  }

  ritual(index: number) {
    this.require('活動')
    const c = this.me.supports[index]
    if (c?.type !== '儀式' || !c.complete || c.delay!==undefined) throw Error('無可執行的儀式')
    this.complete(index)
    this.advance('執行儀式','活動')
  }
  private complete(index:number){
    const c=this.me.supports[index]
    this.me.supports.splice(index,1)
    this.me.asylum.push(c.name)
    c.complete?.(this.local,this.level)
    this.drawExtra(c.completeDraw)
    if(this.config.rules.exploration&&c.type==='儀式'){
      this.me.rituals++
      if(this.me.rituals>=ritualGoal&&this.winner===null)this.objective='禁忌儀式'
    }
    this.log('完成 '+c.name)
  }

  declare(attacks: Unit[], reflect?: Unit, options: Omit<NonNullable<ConstructorParameters<typeof Encounter>[2]>, 'awakening'> = {}) {
    this.require('活動')
    if(this.me.field.some(c=>forced(c)&&!attacks.includes(c)))throw Error('偏執警探必須侵蝕')
    this.battle = new Encounter(this.local,attacks,{...options,madness:this.config.rules.madness,fullIntercept:this.config.rules.fullIntercept,awakening:this.level},
      reflect && {unit:reflect,timing:this.config.rules.reflection})
    for(const c of attacks)if(c.original==='老練的警探'){
      lose(this.me,1)
      this.log('瘋狂能力 · 偏執警探')
      if(this.winner!==null)break
    }
    this.advance('宣告侵蝕 '+attacks.length+(reflect?'、自省':''),'交鋒')
  }
  private combat() {
    this.require('交鋒')
    return this.battle!
  }
  forecast(a:Unit,d?:Unit){return this.combat().forecast(a,d)}
  pair(pairs: [Unit,Unit][]) {
    this.combat().pair(pairs)
    this.log('安定 '+pairs.length)
  }
  compensate(unit?: Unit) {
    this.combat().compensate(unit)
    this.advance(unit?'代償 '+(this.actor?'你':'電腦')+'・'+unit.name+' 污染 +1，SIN −1，安定 +3':'不代償','交鋒')
  }
  react(s: Side, card: Reaction, target: Unit) {
    this.combat().play(s===this.actor?0:1,card,target)
    this.log('座位 '+s+' 打出 '+card)
  }
  pass(s: Side) {
    this.combat().pass(s===this.actor?0:1)
    this.log('座位 '+s+' 放棄')
  }
  resolve() {
    const entry = this.combat().resolveNext()
    this.log('結算 '+entry.card+' → '+entry.target.name+(entry.applied?' '+reactions[entry.card].text:' 失效'))
    return entry
  }
  finish(details:string[] = []) {
    const before=this.seats.map(p=>p.sin)
    const result = this.combat().finish()
    for(const line of details)this.log(line,before)
    for(const c of this.battle!.flips){
      this.log('瘋狂翻面 · '+(this.seats[0].field.includes(c)?'你':'電腦')+' · '+c.original+' → '+c.name,before)
    }
    this.battle = undefined
    this.advance('交鋒結算','結束')
    if (this.phase==='結束') {
      this.hooks('end')
      this.hooks('cleanup')
      this.advance('回合末效果','結束')
    }
    return result
  }
  end(discard: number[] = []) {
    this.require('結束')
    const p = this.me
    if (discard.length !== Math.max(0,p.hand.length-7)) throw Error('須棄至七張')
    for (const i of indices(discard,p.hand.length)) p.asylum.push(p.hand.splice(i,1)[0])
    this.advance('棄牌 '+discard.length,'低語')
  }
  whisper() {
    this.require('低語')
    this.refill()
    const card = this.pile.shift()!
    this.resolved.push(card)
    const level=this.level
    this.level = whisper(this.local,level,ps=>{
      card.effect(ps,level)
      if(this.fullIntercept)this.log('遭遇・'+card.name.split(' ·')[0])
    },this.config.rules.god, this.fullIntercept?()=>this.log('夢囈・當前玩家'):undefined)
    this.advance(this.fullIntercept?'低語 '+card.name.split(' ·')[0]+(level>=12?'・完全甦醒':''):'低語 '+card.name,'清醒')
    this.viewed = undefined
    if (this.winner === null) {
      this.active = other(this.active)
      this.number++
    }
  }
}

