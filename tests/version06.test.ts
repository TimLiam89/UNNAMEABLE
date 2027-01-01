import {expect,test} from 'vitest'
import {Encounter} from '../src/engine/encounter'
import {player,type Unit} from '../src/engine/state'
import {Duel} from '../src/duel'

const unit=(attack:number,defense:number):Unit=>({
  name:'警探',type:'人物',attack,defense,tapped:false,mind:2,pollution:0
})

test.each([[6,1,0,1],[2,2,1,1],[1,4,1,0]])('完全攔截 ◆%i ◇%i 不損失 SIN',(atk,def,counter,taint)=>{
  const a=unit(atk,0),d=unit(0,def)
  const e=new Encounter([player([a]),player([d])],[a],{fullIntercept:true})
  expect(e.forecast(a,d)).toMatchObject({damage:0,counter,taint})
  expect(e.forecast(a)).toMatchObject({damage:atk})
  e.pair([[a,d]])
  e.compensate()
  e.pass(0);e.pass(1)
  expect(e.finish().losses).toEqual([0,0])
  expect([a.pollution,d.pollution]).toEqual([counter,taint])
})

test('代償付費、反應累加、崩潰仍攔截，另一路直擊',()=>{
  const a=unit(4,1),b=unit(3,2),d=unit(1,1)
  d.pollution=1
  const p=player([a,b],10,4),q=player([d],10,4)
  p.hand.push('揭露真相')
  q.hand.push('拒絕理解')
  const e=new Encounter([p,q],[a,b],{fullIntercept:true})
  e.pair([[a,d]])
  e.compensate(d)
  expect(q.sin).toBe(9)
  e.play(0,'揭露真相',a)
  e.play(1,'拒絕理解',d)
  const preview=e.forecast(a,d)
  expect(preview).toMatchObject({attack:6,defense:6,counter:1,taint:0,damage:0})
  e.pass(0);e.pass(1)
  e.resolveNext();e.resolveNext()
  expect(e.forecast(a,d)).toEqual(preview)
  expect(e.finish().losses).toEqual([0,3])
  expect([p.sin,q.sin,q.asylum.length]).toEqual([10,6,2])
})

test('逐組演出期間不提前結算，直擊與低語分開記錄',()=>{
  const d=new Duel(()=>.35)
  d.stepTurns=true
  const a=unit(6,1),b=unit(3,1),c=unit(1,1)
  c.type='異常'
  d.human.field.push(a,b)
  d.bot.field.push(c)
  d.human.hand=[]
  d.bot.hand=[]
  d.next();d.choose(a);d.choose(b);d.next()
  expect(d.game.stage).toBe('ready')
  expect(d.strikes.map(x=>x.damage)).toEqual([0,3])
  expect([c.pollution,d.bot.sin]).toEqual([0,30])
  d.continueTurn()
  expect(d.game.phase).toBe('結束')
  expect([c.pollution,d.bot.sin]).toEqual([1,27])
  expect(d.lastClash[0]).toContain('污染 +1')
  expect(d.lastClash[1]).toContain('SIN −3')
  d.continueTurn()
  expect(d.game.history.at(-1)?.action).toContain('低語')
})
