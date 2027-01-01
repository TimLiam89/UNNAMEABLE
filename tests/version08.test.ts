import {expect,test} from 'vitest'
import {Duel,units} from '../src/duel'
import {faces,collapse} from '../src/data/madness'
import {spellMap} from '../src/data/tides'
import type {Unit} from '../src/engine/state'

function unit(name:string):Unit{
  const base=units.get(name)!
  return {...base,pollution:base.mind-1,tapped:false}
}
function scene(){
  const g=new Duel(()=>.42).game
  for(const p of g.seats)p.hand=[]
  return g
}
function clash(g:ReturnType<typeof scene>,a:Unit,d:Unit,pay=false){
  g.declare([a]);g.pair([[a,d]]);g.compensate(pay?d:undefined)
  g.pass(0);g.pass(1);g.finish()
}
function next(g:ReturnType<typeof scene>){
  if(g.phase==='活動'){g.declare([]);g.finish()}
  g.end([]);g.whisper();g.wake()
  if(g.winner===null)g.draw()
}

test('所有人物都有對應卡面，異常不翻面',()=>{
  expect(faces.map(x=>x.base).sort()).toEqual([...units.values()].filter(c=>c.type==='人物').map(c=>c.name).sort())
  expect(new Set(faces.map(f=>f.name)).size).toBe(10)
  expect(collapse(unit('裂顎海鰻'))).toBe(false)
})
test('平手同時翻面，保留橫置，污染歸零，第二次崩潰入院',()=>{
  const g=scene(),[p,q]=g.seats
  const a=unit('守燈人'),d=unit('報社記者')
  p.field.push(a);q.field.push(d)
  clash(g,a,d)
  expect(g.history.filter(h=>h.action.startsWith('瘋狂翻面'))).toHaveLength(2)
  expect(a).toMatchObject({name:'引魂燈使',tapped:true,pollution:0})
  expect(d).toMatchObject({name:'末日預言者',tapped:true,pollution:0})
  expect([p.sin,q.sin]).toEqual([30,30])
  next(g);next(g)
  a.pollution=d.pollution=1
  clash(g,a,d)
  expect(p.asylum).toEqual(['守燈人'])
  expect(q.asylum).toEqual(['報社記者'])
})
test('代償滿污染仍完成攔截，異常直接入院',()=>{
  const g=scene(),[p,q]=g.seats
  const a=unit('魂燈水母'),d=unit('老練的警探')
  p.field.push(a);q.field.push(d)
  clash(g,a,d,true)
  expect([p.field.length,p.asylum.length,q.sin]).toEqual([0,1,29])
  expect(d).toMatchObject({name:'偏執警探',attack:5,defense:0,pollution:0})
})
test('偏執警探強制攻擊，代價可致死',()=>{
  const g=scene(),p=g.seats[0],c=unit('老練的警探')
  collapse(c);p.field.push(c)
  expect(()=>g.declare([])).toThrow('必須侵蝕')
  p.sin=1;g.declare([c])
  expect([g.winner,g.phase]).toEqual([1,'終局'])
})
test.each(faces.filter(f=>f.base!=='老練的警探'))('清醒能力 $name',f=>{
  const g=scene(),[p,q]=g.seats
  const c=unit(f.base),other=unit('老練的警探')
  collapse(c);q.field.push(c,other)
  q.supports.push({...spellMap.get('凝視深淵')!})
  g.declare([]);g.finish();g.end([]);g.whisper()
  p.clues=6;p.sin=q.sin=20
  g.wake()
  expect(g.history.some(h=>h.action==='瘋狂能力 · '+f.name)).toBe(true)
  switch(f.base){
    case '報社記者':expect([q.clues,q.sin]).toEqual([1,19]);break
    case '精神科醫師':expect([other.pollution,q.sin]).toEqual([1,19]);break
    case '大學教授':expect([q.hand.length,q.sin]).toEqual([1,19]);break
    case '神祕學調查員':expect([q.cognition,q.sin]).toEqual([4,18]);break
    case '狂熱信徒':expect([p.sin,q.sin]).toEqual([19,19]);break
    case '深海祭司':expect([q.rituals,q.sin]).toEqual([1,19]);break
    case '守燈人':expect([p.sin,q.sin]).toEqual([19,21]);break
    case '密考學者':expect([q.clues,q.cognition]).toEqual([1,3]);break
    case '沉船潛水員':expect(p.sin).toBe(18);break
  }
})
