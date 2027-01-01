import cards from './cards.json'
import {heal,lose,type Players,type Unit} from '../engine/state'
import type {ExtraCard} from '../engine/match'

export const bloodThreshold=6
export const arrivals=[
  {name:'守燈人',type:'人物',cost:2,attack:2,defense:3,mind:2},
  {name:'密考學者',type:'人物',cost:3,attack:2,defense:3,mind:3},
  {name:'沉船潛水員',type:'人物',cost:3,attack:3,defense:5,mind:4},
  {name:'裂顎海鰻',type:'異常',cost:3,attack:6,defense:1,mind:2},
  {name:'魂燈水母',type:'異常',cost:2,attack:3,defense:2,mind:2},
  {name:'玄武岩巨像',type:'異常',cost:5,attack:5,defense:5,mind:4}
]
export const allUnits=[...cards,...arrivals]
function cleanse([p]:Players){
  for(const c of p.field) c.pollution=Math.max(0,c.pollution-1)
}
export const entry:Record<string,{text:string,run:(ps:Players,n:number,c:Unit)=>void}>={
  守燈人:{text:'登場時恢復 1 SIN',run:([p],n)=>heal(p,1,n)},
  密考學者:{text:'登場時若有儀式或遺物，恢復 2 SIN',run:([p],n)=>{if(p.supports.length)heal(p,2,n)}},
  沉船潛水員:{text:'登場時己方全體移除 1 污染',run:cleanse},
  裂顎海鰻:{text:'登場時自己失去 2 SIN',run:([p])=>lose(p,2)},
  魂燈水母:{text:'登場時對手失去 1 SIN',run:([,q])=>lose(q,1)},
  玄武岩巨像:{text:'甦醒值達 8 時登場，永久侵蝕 +2',run:(_,n,c)=>{if(n>=8)c.attack+=2}}
}
export const reactions={
  揭露真相:{cost:1,stat:'attack',amount:2,target:'全部',text:'己方侵蝕 +2'},
  拒絕理解:{cost:1,stat:'defense',amount:2,target:'人物',text:'己方人物安定 +2'},
  深淵屏障:{cost:1,stat:'defense',amount:3,target:'異常',text:'己方異常安定 +3'},
  雷霆之戟:{cost:2,stat:'attack',amount:4,target:'全部',text:'己方侵蝕 +4'},
  蝕日之環:{cost:2,stat:'defense',amount:4,target:'全部',text:'己方安定 +4'}
} as const
export function isReaction(name:string):name is keyof typeof reactions{
  return Object.hasOwn(reactions,name)
}
export function accepts(name:keyof typeof reactions,c:Unit){
  const {target}=reactions[name]
  return target==='全部'||target===c.type
}

export const spells:(ExtraCard & {text:string})[]=[
  {name:'深呼吸',type:'事件',cost:1,text:'恢復 2 SIN',effect:([p],n)=>heal(p,2,n)},
  {name:'血之契約',type:'事件',cost:1,text:'支付 1 SIN，對手失去 2 SIN',sinCost:1,effect:([,p])=>lose(p,2)},
  {name:'淨潮',type:'事件',cost:2,text:'己方全體移除 1 污染',effect:cleanse},
  {name:'赤月碎裂',type:'事件',cost:3,text:'雙方各失去 3 SIN',effect:ps=>ps.forEach(p=>lose(p,3))},
  {name:'禁書殘頁',type:'事件',cost:1,sinCost:2,text:'支付 2 SIN，抽 2 張',draw:2},
  {name:'沉沒聖堂',type:'事件',cost:2,text:'摧毀敵方最早的儀式或遺物',effect:([,q])=>{
    const c=q.supports.shift()
    if(c)q.asylum.push(c.name)
  }},
  {name:'血潮祭典',type:'儀式',cost:2,delay:2,accelerateAt:bloodThreshold,text:'倒數 2，入場時對手有 6 枚以上線索則改為 1。完成時對手失去 4 SIN',complete:([,q])=>lose(q,4)},
  {name:'守夜燭陣',type:'儀式',cost:2,delay:1,text:'下次己方清醒，恢復 3 SIN 並全體淨化 1',complete:(ps,n)=>{heal(ps[0],3,n);cleanse(ps)}},
  {name:'凝視深淵',type:'儀式',cost:3,delay:2,text:'兩次己方清醒後，抽 3 張',completeDraw:3},
  {name:'迷航羅盤',type:'遺物',cost:3,text:'每次己方清醒，額外獲得 1 認知',bonus:1},
  {name:'紫晶顱骨',type:'遺物',cost:3,text:'每次己方清醒，雙方各失去 1 SIN',onWake:ps=>ps.forEach(p=>lose(p,1))}
]
export const tides=[...arrivals.map(c=>c.name),'淨潮','赤月碎裂','禁書殘頁','深淵屏障','雷霆之戟','血潮祭典','守夜燭陣','凝視深淵','迷航羅盤','紫晶顱骨','沉沒聖堂','蝕日之環']
export const spellMap=new Map(spells.map(c=>[c.name,c]))
export function costOf(name:string){
  return isReaction(name)?reactions[name].cost:spellMap.get(name)?.cost??allUnits.find(c=>c.name===name)!.cost
}

