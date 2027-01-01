import {forced,warning} from './data/madness'
import {planCard,planCombat,pairUnits,type Strategy} from './strategy'
import {allUnits as cards,accepts,isReaction,reactions,spells,spellMap,tides,costOf} from './data/tides'
import { Match } from './engine/match'
import { heal, lose, type Unit, type Reaction } from './engine/state'

export const units = new Map(cards.map(c=>[c.name,c]))
export const reveal = '揭露真相', resist = '拒絕理解'
export const notes:Record<string,string>=Object.fromEntries([
  ...Object.entries(reactions).map(([name,r])=>[name,'反應 · '+r.text]),
  ...spells.map(c=>[c.name,c.type+' · '+c.text])
])
const original=[...cards.slice(0,10).map(c=>c.name),reveal,resist,'深呼吸','血之契約']
export const catalogue=[...original,...tides]
export const starter=original.flatMap((name,i)=>Array<string>(i<12?3:2).fill(name))
export const tideDeck=[...tides,'報社記者','狂熱信徒'].flatMap(n=>[n,n])
export const balancedTide=[...tideDeck]
for(const [i,n] of ['魂燈水母','裂顎海鰻','守燈人','沉船潛水員','守夜燭陣','密考學者','玄武岩巨像','老練的警探'].entries()){
  const removed=['沉沒聖堂','紫晶顱骨','赤月碎裂','凝視深淵'][Math.floor(i/2)]
  balancedTide[balancedTide.indexOf(removed)]=n
}
function build(list:string[],last:string[]){
  return [...list.flatMap(n=>[n,n,n]),...last.flatMap(n=>[n,n])]
}
export const inquiry=build(['報社記者','守燈人','老練的警探','密考學者','精神科醫師','大學教授','沉船潛水員','神祕學調查員','拒絕理解','深呼吸'],['淨潮','沉沒聖堂','迷航羅盤','守夜燭陣','蝕日之環'])
inquiry[inquiry.indexOf('沉沒聖堂')]='禁書殘頁'
export const covenant=build(['血潮祭典','守夜燭陣','凝視深淵','報社記者','狂熱信徒','守燈人','密考學者','沉船潛水員','禁書殘頁','老練的警探'],['深淵屏障','魂燈水母','迷航羅盤','沉沒聖堂','深呼吸'])
export const presets:Record<string,string[]>={'阿卡姆檔案':starter,'霧城調查局':inquiry,'深淵聖約':covenant,'深潮密儀 0.5':balancedTide}
export function route(deck:string[]){
  if(deck.filter(n=>spellMap.get(n)?.type==='儀式').length>=7)return '儀式'
  if(deck.filter(n=>['密考學者','大學教授','精神科醫師'].includes(n)).length>=7)return '調查'
  return '戰鬥'
}
export type Contact='亞瑟'|'伊萊亞斯'
export function validDeck(deck:unknown):deck is string[]{
  return Array.isArray(deck)&&deck.length===40&&deck.every(n=>
    catalogue.includes(n)&&deck.filter(x=>x===n).length<=3)
}
export type Strike = {side:number, from:number, to:number, blocked:boolean, taint:number, counter:number}
export class Duel {
  lastClash:string[]=[]
  get strikes(){
    const g=this.game
    if(!g.stage||g.winner!==null)return []
    return this.attacks.map((a,i)=>{
      const d=this.blocks.get(a)
      const r=g.forecast(a,d)
      const result=(c:Unit,n:number)=>(c===a?'攻方 ':'守方 ')+c.name+' 污染 +'+n+'（'+(c.pollution+n)+'/'+c.mind+'）'+(c.pollution+n>=c.mind?' '+warning(c):'')
      const details=[r.counter?result(a,r.counter):'',d&&r.taint?result(d,r.taint):'',
        d&&d.pollution>=d.mind?d.name+' 代償後'+warning(d):''].filter(Boolean)
      const label=(i+1)+' · '+a.name+' ◆'+r.attack+' → '+(d?d.name+' ◇'+r.defense:'直擊'+(g.actor?'你':'電腦'))
      const effect=d?'攔截 · SIN 0　'+details.join('、'):'直擊 · SIN −'+r.damage
      return {...r,side:g.actor,from:g.seats[g.actor].field.indexOf(a),
        to:d?g.seats[1-g.actor].field.indexOf(d):-1,blocked:!!d,label,effect}
    })
  }
  game: Match
  attacks: Unit[] = []
  blocks = new Map<Unit,Unit>()
  focus?: Unit
  reflect?: Unit
  reaction?: Reaction
  discarded = new Set<number>()
  declaring = false
  report: string[] = []

  readonly routes:ReturnType<typeof route>[]
  constructor(random = Math.random, contact:Contact='亞瑟', deck=starter,
    private simulation?:{opponent:string[],first:0|1,legacy?:boolean,classic?:boolean,v06?:boolean,v071?:boolean}, private styles:[Strategy,Strategy]=['進攻型','進攻型'],
    opponent?:string[]) {
    const rival=simulation?.opponent??opponent??(deck.some(n=>tides.includes(n))?balancedTide:starter)
    this.routes=[route(deck),route(rival)]
    this.game = new Match({
      decks:[deck,rival], first:simulation?.first??0, contacts:[contact,contact==='亞瑟'?'伊萊亞斯':'亞瑟'], order:'shuffle',random,
      rules:{ madness:!simulation?.legacy&&!simulation?.classic&&!simulation?.v06&&!simulation?.v071,exploration:!simulation?.legacy&&!simulation?.classic&&!simulation?.v06,fullIntercept:!simulation?.legacy&&!simulation?.classic,secondBonus:!simulation?.legacy,secondCognition:0,extraCognition:'uncapped',reflection:'declare',
        god:'combined',emptyDraw:3,recycle:true,redraw:true },
      extra:spells,
      whispers:[
        {name:'寂靜 · 無事發生',effect:()=>{}},
        {name:'噩夢 · 當前玩家 −1',effect:([p])=>lose(p,1)},
        {name:'潮聲 · 雙方 −1',effect:ps=>ps.forEach(p=>lose(p,1))},
        {name:'晨霧 · 雙方恢復 1',effect:(ps,n)=>ps.forEach(p=>heal(p,1,n))}
      ]
    })
    // 試玩局雙方保證至少一張一費單位，交換時維持牌庫總數。
    for (const i of [0,1] as const) {
      const {hand,deck}=this.game.seats[i]
      if (!hand.some(n=>units.get(n)?.cost===1)){
        const j=deck.findIndex(n=>units.get(n)?.cost===1)
        if(j>=0) [hand[0],deck[j]]=[deck[j],hand[0]]
      }
    }
    this.advance()
  }
  get human(){return this.game.seats[0]}
  get bot(){return this.game.seats[1]}
  get targets(){
    return this.human.field.filter(c=>this.reaction && accepts(this.reaction,c))
  }
  canPlay(n:string){
    const g=this.game, p=this.human, c=units.get(n)
    if (g.stage==='reaction') return g.priority===0 && isReaction(n) &&
      p.cognition>=reactions[n].cost && p.field.some(x=>accepts(n,x))
    if(g.phase!=='活動'||this.declaring||g.actor!==0||isReaction(n))return false
    const spell=spellMap.get(n)
    if(!c&&!spell)return false
    if(n==='沉沒聖堂'&&!this.bot.supports.length)return false
    return p.cognition>=costOf(n) && p.sin>=(spell?.sinCost??0)
      && (c?p.field.length<5:spell?.type==='事件'||p.supports.length<3)
  }
  hand(i:number){
    const n=this.human.hand[i]
    if(this.game.phase==='結束'){
      if(!this.discarded.delete(i)) this.discarded.add(i)
    } else if(this.canPlay(n)){
      if(isReaction(n)) this.reaction=this.reaction===n?undefined:n
      else this.game.play(n)
    }
  }
  choose(c:Unit){
    const g=this.game
    if(this.reaction){
      g.react(0,this.reaction,c)
      this.reaction=undefined
      this.advance()
    } else if(g.stage==='pairing'){
      if(this.attacks.includes(c)) this.focus=c
      else if(this.focus){
        for(const [a,d] of this.blocks) if(d===c) this.blocks.delete(a)
        this.blocks.set(this.focus,c)
        this.focus=this.attacks.find(a=>!this.blocks.has(a))
      } else {
        for(const [a,d] of this.blocks) if(d===c) this.blocks.delete(a)
      }
    } else if(g.stage==='compensation'){
      g.compensate(c)
      this.advance()
    } else if(this.declaring){
      if(forced(c))return
      if(this.reflect===c) this.reflect=undefined
      if(this.attacks.includes(c)) this.attacks=this.attacks.filter(a=>a!==c)
      else this.attacks.push(c)
    }
  }
  next(){
    const g=this.game
    if(g.phase==='活動'){
      if(!this.declaring && this.human.field.some(c=>!c.tapped&&!c.fresh)){
        this.attacks=this.human.field.filter(forced)
        this.declaring=true
        return
      }
      g.declare(this.attacks,this.reflect)
      this.declaring=false
    } else if(g.stage==='pairing'){
      g.pair([...this.blocks])
      this.focus=undefined
    } else if(g.stage==='compensation') g.compensate()
    else if(g.stage==='reaction'){this.reaction=undefined;g.pass(0)}
    else if(g.phase==='結束'){g.end([...this.discarded]);this.discarded.clear()}
    this.advance()
  }

  private computer(){
    const p=this.game.seats[this.game.actor]
    const g=this.game,goal=this.routes[g.actor]
    if(g.places.length&&goal!=='戰鬥'){
      if(g.canReveal)return g.revealTruth()
      const plans=p.field.flatMap(c=>g.places.filter(s=>g.canSearch(c,s)).map(site=>({
        c,site,score:site.clues*5-site.cost+(site.effect==='抽 1 張'?2:0)-c.attack*.2+
          (goal==='儀式'&&site.effect==='搜尋首張儀式'?20:0)
      }))).sort((a,b)=>b.score-a.score)
      const best=plans[0]
      if(best&&p.clues<12&&(goal==='調查'||best.site.effect==='搜尋首張儀式'||best.site.effect==='抽 1 張')){
        g.investigate(best.c,best.site)
        if(g.winner!==null)return
        if(g.canReveal)return g.revealTruth()
      }
    }
    while(p.cognition>0){
      const priority=g.places.length&&goal==='儀式'&&p.supports.length<3
        ?p.hand.find(n=>spellMap.get(n)?.type==='儀式'&&costOf(n)<=p.cognition):undefined
      const n=priority??planCard(this.game,this.styles[this.game.actor])
      if(!n) break
      this.game.play(n)
      if(this.game.winner!==null)return
    }
    const plan=planCombat(this.game,this.styles[this.game.actor])
    this.attacks=[...new Set([...plan.attacks,...p.field.filter(forced)])]
    this.game.declare(this.attacks,plan.reflect)
    this.focus=this.attacks[0]
  }
  // The table may pause automatic play at a turn boundary or after a draw.
  stepTurns=false
  continueTurn(){
    if(this.stepTurns) this.advance(this.game.stage==='ready')
  }
  private advance(release=false){
    const g=this.game
    while(g.winner===null){
      const defender=g.seats[1-g.actor]
      if(this.simulation && g.turn>150)throw Error('模擬超出回合限制')
      if(g.phase==='清醒') g.wake()
      else if(g.phase==='抽牌'){
        g.draw()
        if(this.stepTurns && g.history.at(-1)?.action==='抽牌')return
      }
      else if(g.phase==='活動'){
        if(!g.actor&&!this.simulation) return
        this.computer()
      } else if(g.stage==='pairing'){
        if(!this.simulation && g.actor && this.human.field.some(c=>!c.tapped)) return
        if(!g.actor||this.simulation){
          this.blocks=pairUnits(this.attacks,defender.field,this.styles[1-g.actor])
        }
        g.pair([...this.blocks])
      } else if(g.stage==='compensation'){
        const valid=[...this.blocks].filter(([,d])=>d.type==='人物')
        if(!this.simulation && g.actor && valid.length) return
        const choice=valid.find(([a,d])=>a.attack>d.defense && (!g.fullIntercept || (a.attack<d.defense+3 && d.pollution+1<d.mind)))
        g.compensate(defender.sin>1?choice?.[1]:undefined)
      } else if(g.stage==='reaction'){
        if(g.priority===0&&!this.simulation){
          if(this.human.hand.some(n=>this.canPlay(n))) return
          g.pass(0)
        } else {
          const seat=g.priority!
          const p=g.seats[seat]
          const attacking=seat===g.actor
          const possible=attacking?[...this.attacks]:[...this.blocks.values()]
          if(this.styles[seat]!=='進攻型')possible.sort((a,b)=>attacking?b.attack-a.attack:b.defense-a.defense)
          const card=p.hand.filter(isReaction).find(n=>reactions[n].stat===(attacking?'attack':'defense')
            &&p.cognition>=reactions[n].cost&&possible.some(c=>accepts(n,c)))
          if(card)g.react(seat,card,possible.find(c=>accepts(card,c))!)
          else g.pass(seat)
        }
      } else if(g.stage==='resolving') g.resolve()
      else if(g.stage==='ready'){
        const fighting=this.attacks.length>0
        if(this.stepTurns&&fighting&&!release)return
        const lines=this.simulation?[]:this.strikes.map(x=>x.label+'　'+x.effect)
        const {losses}=g.finish(lines)
        if(fighting)this.lastClash=lines
        if(fighting)this.report.unshift(losses[1]?'直擊　'+(g.actor?'你':'電腦')+' SIN −'+losses[1]:'完全攔截　雙方 SIN 不變')
        this.attacks=[]
        this.blocks.clear()
        this.reflect=this.focus=undefined
        if(this.stepTurns&&fighting)return
      } else if(g.phase==='結束'){
        if(!this.simulation && !g.actor && this.human.hand.length>7) return
        g.end(g.seats[g.actor].hand.slice(7).map((_,i)=>i+7))
      } else if(g.phase==='低語'){
        g.whisper()
        this.report.unshift('第 '+(g.turn-Number(g.winner===null))+' 回合　'+g.resolved.at(-1)!.name)
        if(this.stepTurns)return
      } else throw Error('未處理的對局階段')
    }
  }
}



