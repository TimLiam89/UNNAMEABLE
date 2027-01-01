import {expect,test} from 'vitest'
import {Duel,catalogue,starter,tideDeck,validDeck} from '../src/duel'
import {readProfile,writeSlot} from '../src/profiles'
import {tides} from '../src/data/tides'

test('舊存檔升級、另存與重載，保留原始牌組',()=>{
  const custom=[...starter.slice(1),'深呼吸']
  const old=JSON.stringify({deck:custom,reduce:true,contact:'伊萊亞斯'})
  const p=readProfile(null,old)
  expect(p.slots[0].deck).toEqual(custom)
  expect(p.contact).toBe('伊萊亞斯')
  expect(p.reduce).toBe(true)
  const next=writeSlot(p,'迷霧',tideDeck,true)
  expect(next.active).toBe(5)
  expect(next.slots[0].deck).toEqual(custom)
  expect(readProfile(JSON.stringify(next),old)).toEqual(next)
  expect(()=>writeSlot(next,'迷霧',starter,true)).toThrow()
  expect(()=>writeSlot(next,'',starter,false)).toThrow()
  expect(()=>writeSlot(next,'殘缺',starter.slice(1),false)).toThrow()
  expect(writeSlot(next,'新名字',starter,false).slots[5].name).toBe('新名字')
})
test('新卡全數入組，原始預組仍合法',()=>{
  expect(new Set(catalogue).size).toBe(32)
  expect(tides.every(n=>tideDeck.includes(n))).toBe(true)
  expect(validDeck(tideDeck)&&validDeck(starter)).toBe(true)
})
function scene(...hand:string[]){
  const d=new Duel(()=>.51,'亞瑟',tideDeck)
  d.human.hand=hand
  d.human.cognition=30
  return d
}
function round(d:Duel){
  const g=d.game
  for(let t=0;t<2;t++){
    g.declare([])
    g.finish()
    g.end(g.seats[g.actor].hand.slice(7).map((_,i)=>7+i))
    g.whisper()
    g.wake()
    if(g.winner!==null)return
    g.draw()
  }
}
test('三格共享、禁止提前完成、倒數後退場與遺物加成',()=>{
  const d=scene('血潮祭典','迷航羅盤','守夜燭陣','紫晶顱骨')
  const {human:p,game:g}=d
  p.sin=18
  for(const n of p.hand.slice(0,3))g.play(n)
  expect(()=>g.play('紫晶顱骨')).toThrow('已滿')
  expect(()=>g.ritual(0)).toThrow()
  round(d)
  expect(p.cognition).toBe(3)
  expect(p.supports.map(c=>c.name)).toEqual(['血潮祭典','迷航羅盤'])
  expect(p.asylum).toContain('守夜燭陣')
  expect(p.sin).toBeGreaterThanOrEqual(19)
  const before=d.bot.sin
  round(d)
  expect(d.bot.sin).toBeLessThanOrEqual(before-3)
  expect(p.asylum).toContain('血潮祭典')
  expect(p.supports).toHaveLength(1)
})
test('遺物疊加、事件摧毀最早支援牌、抽牌與污染清除',()=>{
  const d=scene('迷航羅盤','迷航羅盤','禁書殘頁','報社記者','淨潮')
  const p=d.human,g=d.game
  g.play('迷航羅盤')
  g.play('迷航羅盤')
  g.play('禁書殘頁')
  expect(p.sin).toBe(28)
  expect(p.deck).toHaveLength(33)
  g.play('報社記者')
  p.field[0].pollution=1
  g.play('淨潮')
  expect(p.field[0].pollution).toBe(0)
  expect(p.sin).toBe(28)
  round(d)
  expect(p.cognition).toBe(4)
  d.bot.supports.push({name:'紫晶顱骨',type:'遺物',cost:3},{name:'迷航羅盤',type:'遺物',cost:3})
  p.hand.push('沉沒聖堂')
  g.play('沉沒聖堂')
  expect(d.bot.asylum).toContain('紫晶顱骨')
  expect(d.bot.supports[0].name).toBe('迷航羅盤')
})
test('異常專用反應、費用、後進先出',()=>{
  const d=scene('魂燈水母','守燈人','深淵屏障','雷霆之戟','蝕日之環')
  const g=d.game
  g.play('魂燈水母')
  g.play('守燈人')
  expect(d.bot.sin).toBe(29)
  const [a,b]=d.human.field
  a.fresh=false
  g.declare([a])
  g.pair([])
  g.compensate()
  expect(()=>g.react(0,'深淵屏障',b)).toThrow()
  const before=d.human.cognition
  for(const r of ['深淵屏障','雷霆之戟','蝕日之環'] as const){
    g.react(0,r,a)
    g.pass(1)
  }
  expect(d.human.cognition).toBe(before-5)
  g.pass(0)
  expect(g.resolve().card).toBe('蝕日之環')
  g.resolve()
  g.resolve()
  expect(g.finish().losses[1]).toBe(7)
})
test('事件同批歸零立即平手',()=>{
  const d=scene('赤月碎裂')
  d.human.sin=d.bot.sin=3
  d.hand(0)
  expect(d.game.winner).toBe('draw')
})


