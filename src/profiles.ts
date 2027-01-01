import {strategies,type Strategy} from './strategy'
import {presets,inquiry,covenant,starter,tideDeck,balancedTide,validDeck,type Contact} from './duel'

export type Slot={name:string,deck:string[]}
export type Profile={version:7,strategy:Strategy,opponent:string,contact:Contact,slots:Slot[],active:number,reduce:boolean}
export const key='unnameable.profile.v2'

export function readProfile(raw:string|null,old:string|null):Profile{
  try{
    const p=JSON.parse(raw||old||'null')
    const common={version:7 as const,opponent:Object.hasOwn(presets,p?.opponent)?String(p.opponent):'阿卡姆檔案',strategy:strategies.find(x=>x===p?.strategy)??strategies[0],contact:p?.contact==='伊萊亞斯'?'伊萊亞斯' as const:'亞瑟' as const,reduce:p?.reduce===true}
    if(Array.isArray(p?.slots)&&p.slots.length&&p.slots.every((s:Slot)=>typeof s?.name==='string'&&s.name.trim()&&validDeck(s.deck)))
    {
      const slots:Slot[]=[...p.slots]
      if(p.version!==5&&p.version!==7){
        let name='深潮密儀 0.5'
        while(slots.some(s=>s.name===name))name+='＋'
        slots.push({name,deck:balancedTide})
      }
      if(p.version!==7)for(const label of ['霧城調查局','深淵聖約']){
        let name=label
        while(slots.some(s=>s.name===name))name+='＋'
        slots.push({name,deck:presets[label]})
      }
      return {...common,slots,active:Number.isInteger(p.active)&&p.slots[p.active]?p.active:0}
    }
    const saved=validDeck(p?.deck)
    return {...common,active:0,slots:[
      {name:saved?'原有牌組':'阿卡姆檔案',deck:saved?p.deck:starter},
      {name:'深潮密儀 0.5',deck:balancedTide},
      {name:'深潮密儀展示版',deck:tideDeck},
      {name:'霧城調查局',deck:inquiry},
      {name:'深淵聖約',deck:covenant}
    ]}
  }catch{return readProfile(null,null)}
}
export function load():Profile{
  try{return readProfile(localStorage.getItem(key),localStorage.getItem('unnameable.profile.v1'))}
  catch{return readProfile(null,null)}
}
export function writeSlot(p:Profile,name:string,deck:string[],copy:boolean):Profile{
  name=name.trim()
  if(!validDeck(deck)||!name||name.length>24)throw Error('請輸入 1 至 24 字的名稱並組滿 40 張')
  if(p.slots.some((s,i)=>s.name===name&&(copy||p.active!==i)))throw Error('牌組名稱已使用，請換一個名稱')
  const slots=[...p.slots],active=copy?slots.length:p.active
  slots[active]={name,deck:[...deck]}
  return {...p,slots,active}
}

