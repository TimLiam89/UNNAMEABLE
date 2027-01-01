import {test,expect} from 'vitest'
import {Duel,starter,inquiry,covenant,validDeck,units} from '../src/duel'
import {readProfile} from '../src/profiles'
import {locations} from '../src/data/locations'
import {spellMap} from '../src/data/tides'

function setup(){
  const d=new Duel(()=>.42,'亞瑟',inquiry)
  const c={...units.get('沉船潛水員')!,tapped:false,fresh:false,pollution:0}
  d.human.field.push(c)
  return {d,g:d.game,c,p:d.human}
}
test('調查限制、橫置、替換地點與行動費用',()=>{
  const {g,c,p,d}=setup()
  const [site,...rest]=g.places
  expect(g.fullIntercept).toBe(true)
  expect(g.places).toHaveLength(3)
  expect(g.canSearch({...c},site)).toBe(false)
  c.fresh=true
  expect(()=>g.investigate(c,site)).toThrow()
  c.fresh=false
  c.tapped=true
  expect(g.canSearch(c,site)).toBe(false)
  c.tapped=false
  p.cognition=0
  expect(g.canSearch(c,site)).toBe(false)
  p.cognition=2
  expect(g.canSearch(c,locations.find(x=>!g.places.includes(x))!)).toBe(false)
  g.investigate(c,site)
  expect([c.tapped,p.cognition,p.clues]).toEqual([true,1,site.clues])
  expect(g.places.slice(0,2)).toEqual(rest)
  expect(g.places).not.toContain(site)
  const another={...c,tapped:false}
  p.field.push(another)
  expect(g.canSearch(another,rest[0])).toBe(false)
  expect(()=>g.declare([c])).toThrow()
  expect(g.canSearch(d.bot.field[0]??another,site)).toBe(false)
})
test('線索上限 12，仍須支付 2 認知才能揭露',()=>{
  const {g,c,p}=setup()
  expect(()=>g.revealTruth()).toThrow()
  p.clues=11
  p.cognition=2
  g.investigate(c,g.places[0])
  expect(p.clues).toBe(12)
  expect(g.winner).toBeNull()
  expect(()=>g.revealTruth()).toThrow()
  p.cognition=2
  g.revealTruth()
  expect([g.phase,g.winner,g.victory,p.cognition]).toEqual(['終局',0,'揭露真相',0])
  expect(()=>g.revealTruth()).toThrow()
})
test('重複儀式僅在倒數完成時計數，第三次即終局',()=>{
  const {g,p,d}=setup()
  p.rituals=2
  p.supports.push({...spellMap.get('守夜燭陣')!})
  expect(g.winner).toBeNull()
  d.bot.hand=[]
  g.declare([]);g.finish();g.end([]);g.whisper()
  g.wake();g.draw();g.declare([]);g.finish();g.end([]);g.whisper()
  g.wake()
  expect([g.winner,g.victory,g.phase,p.rituals]).toEqual([0,'禁忌儀式','終局',3])
})
test('舊版自訂牌組與出戰選擇保留，新預組各追加一次',()=>{
  const slots=[{name:'舊牌組',deck:starter},{name:'霧城調查局',deck:starter}]
  const p=readProfile(JSON.stringify({version:5,slots,active:1}),null)
  expect(p.active).toBe(1)
  expect(p.slots.slice(0,2)).toEqual(slots)
  expect(p.slots.slice(2).map(x=>x.deck)).toEqual([inquiry,covenant])
  expect(p.slots.every(s=>validDeck(s.deck))).toBe(true)
  expect(readProfile(JSON.stringify(p),null)).toEqual(p)
})
test('三副牌由開局自動推進，三種勝因都能達成',()=>{
  const victories=new Set()
  for(const deck of [starter,inquiry,covenant])for(let i=0;i<30;i++){
    let seed=101+i
    const d=new Duel(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),'亞瑟',deck,
      {opponent:starter,first:i%2?0:1},[deck===starter?'進攻型':deck===inquiry?'防守型':'控制型','進攻型'])
    expect(d.game.phase).toBe('終局')
    if(d.game.winner===0)victories.add(d.game.victory)
  }
  expect(victories).toEqual(new Set(['精神崩潰','揭露真相','禁忌儀式']))
})
