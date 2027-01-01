import {allUnits, costOf, reactions, isReaction, accepts, spellMap} from './data/tides'
import type {Match} from './engine/match'
import type {Unit} from './engine/state'

export const strategies=['進攻型','防守型','控制型'] as const
export type Strategy=typeof strategies[number]
const units=new Map(allUnits.map(c=>[c.name,c]))

// Only use public board information and the acting player's own hand and preview.
export function planCard(g:Match,style:Strategy){
  const p=g.seats[g.actor], q=g.seats[1-g.actor]
  const lethalWhisper=g.peek(g.actor)?.includes('−1') && p.sin<=2
  const usable=p.hand.filter(n=>{
    if(isReaction(n)||costOf(n)>p.cognition)return false
    if(units.has(n))return p.field.length<5 && (n!=='裂顎海鰻'||p.sin>2)
    const spell=spellMap.get(n)!
    if(spell.type!=='事件')return p.supports.length<3
    if(n==='淨潮')return p.field.some(x=>x.pollution)
    if(n==='沉沒聖堂')return q.supports.length>0
    if(n==='深呼吸')return p.sin<29
    if(n==='赤月碎裂')return p.sin>3
    return p.sin>(spell.sinCost??0)
  })
  const attack=(name:string)=>units.get(name)?.attack??0
  if(style==='進攻型')return usable.sort((a,b)=>attack(b)-attack(a))[0]
  const defensive=style==='防守型'
  const healthy=p.sin>10&&!lethalWhisper
  const summon=p.field.length<2
  const reserve=p.hand.filter(isReaction).filter(r=>reactions[r].stat===(defensive?'defense':'attack')
    &&p.field.some(c=>!c.tapped&&accepts(r,c)&&(defensive||!c.fresh)))
    .map(r=>reactions[r].cost).sort()[0]??0
  const score=(n:string)=>{
    if((n==='血之契約'&&q.sin<=2)||(n==='赤月碎裂'&&q.sin<=3))return 100
    if(n==='沉沒聖堂')return 30
    if(!healthy && ['守夜燭陣','深呼吸','守燈人'].includes(n))return 22
    const c=units.get(n)
    if(c)return (summon?15:0)+(defensive?2*c.defense+c.attack:c.attack*1.6+c.defense)+c.mind*.5
    if(n==='淨潮')return p.field.filter(c=>c.pollution).length*4
    if(n==='禁書殘頁')return p.hand.length<=3&&healthy?9:-1
    if(n==='紫晶顱骨'||n==='赤月碎裂')return p.sin>q.sin+3?4:-1
    if(spellMap.get(n)?.type!=='事件')return (defensive?6:13)-(g.awakening>=8?6:0)
    return n==='血之契約'?6:3
  }
  return usable.filter(n=>score(n)>0 && (summon||score(n)>=20||costOf(n)+reserve<=p.cognition))
    .sort((a,b)=>score(b)-score(a))[0]
}

export function planCombat(g:Match,style:Strategy){
  const p=g.seats[g.actor], q=g.seats[1-g.actor]
  const ready=p.field.filter(c=>!c.fresh&&!c.tapped)
  if(style==='進攻型')return {attacks:ready,reflect:undefined}
  const risk=q.field.reduce((v,c)=>v+c.attack,0)
  const defensive=style==='防守型'
  const pressure=ready.reduce((v,c)=>v+c.attack,0)
  const blockers=q.field.filter(c=>!c.tapped).length
  const unblocked=g.fullIntercept
    ? ready.map(c=>c.attack).sort((a,b)=>b-a).slice(blockers).reduce((v,n)=>v+n,0)
    : pressure-q.field.filter(c=>!c.tapped).reduce((v,c)=>v+c.defense,0)
  if(unblocked>=q.sin)return {attacks:ready,reflect:undefined}
  const keep=defensive?Math.min(2,Math.ceil(risk/6)):Number(risk>=p.sin||g.awakening>=10&&risk>0)
  const held=ready.slice().sort((a,b)=>(b.defense-b.attack)-(a.defense-a.attack))
    .slice(0,Math.min(keep,Math.max(0,ready.length-1)))
  const options=ready.filter(c=>!held.includes(c))
  const reflect=options.filter(c=>c.type==='人物'&&c.defense>=(g.awakening>=8?4:2)
    &&c.attack<=(defensive?2:1)&&p.sin<(defensive?28:15))
    .sort((a,b)=>b.defense-a.defense)[0]
  return {attacks:options.filter(c=>c!==reflect),reflect}
}

export function pairUnits(attacks:Unit[],available:Unit[],style:Strategy){
  const pairs=new Map<Unit,Unit>()
  const pool=available.filter(c=>!c.tapped).sort((a,b)=>b.defense-a.defense)
  for(const a of [...attacks].sort((a,b)=>b.attack-a.attack)){
    if(!pool.length)break
    let i=0
    if(style==='控制型'){
      // Use the smallest outright winning blocker if possible.
      i=Math.max(0,pool.filter(c=>c.defense>a.attack).length-1)
    }
    pairs.set(a,pool.splice(i,1)[0])
  }
  return pairs
}
