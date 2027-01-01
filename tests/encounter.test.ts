import { expect, test } from 'vitest'
import cards from '../src/data/cards.json'
import { Encounter } from '../src/engine/encounter'
import { leave, outcome, player, whisper, pollute } from '../src/engine/state'
import type { Unit, Players } from '../src/engine/state'

function unit(name: string, patch: Partial<Unit> = {}): Unit {
  const base = cards.find(c => c.name === name)
  if (!base) throw Error(name)
  return { ...base, pollution: 0, tapped: false, ...patch }
}
function setup(attack = 5, defense = 3, patch: Partial<Unit> = {}, sin = 30) {
  const a = unit('無面的訪客', { attack })
  const d = unit('大學教授', { defense, ...patch })
  const p = player([a], 30, 2)
  const q = player([d], sin, 2)
  const e = new Encounter([p, q], [a])
  e.pair([[a, d]])
  return { a, d, p, q, e }
}
function close(e: Encounter) {
  e.pass(0)
  e.pass(1)
  return e.finish()
}

test('T05 代償反勝', () => {
  const {a,d,p,q,e} = setup()
  e.compensate(d)
  expect(e.stats(d).defense).toBe(6)
  close(e)
  expect([a.pollution,d.pollution,p.sin,q.sin]).toEqual([1,1,29,29])
})

test('T06 代償後仍落敗', () => {
  const {d,q,e} = setup(7,2)
  e.compensate(d)
  expect(e.stats(d).defense).toBe(5)
  close(e)
  expect([d.pollution,q.sin]).toEqual([2,26])
})

test('T07 滿污染延後退場', () => {
  const {d,q,e} = setup(7,2,{pollution:2})
  e.compensate(d)
  expect(q.field).toContain(d)
  expect(e.stats(d).defense).toBe(5)
  expect(close(e).changes.get(d)).toBe(0)
  expect(q.sin).toBe(27)
  expect(q.field).toHaveLength(0)
  expect(q.asylum[0]).toMatchObject({name:d.name,pollution:0})
})

test('T08 代償致死，禁止反應', () => {
  const {d,e} = setup(5,3,{},1)
  e.compensate(d)
  expect(outcome(e.players)).toBe('attacker')
  expect(e.stage).toBe('over')
  expect(() => e.pass(0)).toThrow()
})

test('T09 同批歸零', () => {
  const a = unit('老練的警探'), b = unit('報社記者'), d = unit('精神科醫師')
  const e = new Encounter([player([a,b],1),player([d],1)], [a,b])
  e.pair([[a,d]])
  e.compensate()
  expect(close(e)).toMatchObject({result:'draw',losses:[1,1]})
})

test('T10 低語跨門檻不追溯', () => {
  const ps: Players = [player(),player()]
  expect(whisper(ps,3,()=>{},'combined')).toBe(4)
  expect(ps.map(p=>p.sin)).toEqual([30,30])
})

test('T11 躁動自省', () => {
  const c = unit('精神科醫師',{pollution:1})
  const p = player([c],20)
  new Encounter([p,player()],[],{awakening:8},{unit:c,timing:'declare'}).finish()
  expect([p.sin,c.pollution,c.tapped]).toEqual([21,1,true])
})

test.each(['combined','separate'] as const)('T12 甦醒 %s', order => {
  const ps: Players = [player([],10),player([],10)]
  expect(whisper(ps,12,()=>{},order)).toBe(13)
  expect(ps.map(p=>p.sin)).toEqual([6,7])
})

test('T13 卡牌允許異常代償', () => {
  const {e,d} = setup(5,3,{type:'異常',compensate:['allow']})
  e.compensate(d)
  expect(e.stats(d).defense).toBe(6)
  expect(() => e.compensate(d)).toThrow()
})

test('第 9 節兩種扣血順序可能改變勝負', () => {
  for (const order of ['combined','separate'] as const) {
    const ps: Players = [player([],1),player([],3)]
    expect(whisper(ps,12,()=>{},order)).toBe(12)
    expect(outcome(ps)).toBe(order === 'combined' ? 'draw' : 'defender')
  }
})

test('低語致死停止古神效果與甦醒推進', () => {
  const ps: Players = [player([],10),player([],1)]
  expect(whisper(ps,12,([,q])=>{ q.sin = 0 },'combined')).toBe(12)
  expect(ps[0].sin).toBe(10)
})

test('T14 禁止優先', () => {
  const {e,d,q} = setup(5,3,{type:'異常',compensate:['deny','allow']})
  expect(() => e.compensate(d)).toThrow()
  expect([d.pollution,q.sin]).toEqual([0,30])
})

test('T15 只自省跳過反應', () => {
  const c = unit('報社記者')
  const e = new Encounter([player([c]),player()],[],{},{unit:c,timing:'afterCombat'})
  expect(e.stage).toBe('ready')
  expect(() => e.pass(0)).toThrow()
})

test('T16 無進攻但卡牌開放窗口', () => {
  const e = new Encounter([player(),player()],[],{window:['allow']})
  expect(e.turn).toBe(0)
  close(e)
})

test('T17 同目標累加', () => {
  const {e,p,a,q} = setup()
  p.hand.push('揭露真相','揭露真相')
  e.compensate()
  for (let i=0;i<2;i++) {
    e.play(0,'揭露真相',a)
    e.pass(1)
  }
  e.pass(0)
  e.resolveNext()
  e.resolveNext()
  expect([p.cognition,e.stats(a).attack]).toEqual([0,9])
  e.finish()
  expect(q.sin).toBe(23)
  expect(e.stats(a).attack).toBe(5)
})

test('T18 後打先結算，途中不得插入', () => {
  const {e,p,q,a,d} = setup()
  p.hand.push('揭露真相','揭露真相')
  q.hand.push('拒絕理解','拒絕理解')
  e.compensate()
  e.play(0,'揭露真相',a)
  e.play(1,'拒絕理解',d)
  e.pass(0)
  e.pass(1)
  expect(e.resolveNext().card).toBe('拒絕理解')
  expect([e.stats(a).attack,e.stats(d).defense]).toEqual([5,5])
  expect(() => e.play(0,'揭露真相',a)).toThrow()
  expect(() => e.play(1,'拒絕理解',d)).toThrow()
  expect(e.resolveNext().card).toBe('揭露真相')
  expect(e.stage).toBe('ready')
})

test('T19 目標離場不退費', () => {
  const {e,q,d} = setup()
  q.hand.push('拒絕理解')
  e.compensate()
  e.pass(0)
  e.play(1,'拒絕理解',d)
  e.pass(0)
  e.pass(1)
  leave(q,d)
  expect(e.resolveNext().applied).toBe(false)
  expect(q.cognition).toBe(1)
  expect(q.asylum).toContain('拒絕理解')
  expect(() => e.finish()).toThrow('須指定防守卡離場裁定')
})

test('第 8 節多組交鋒範例', () => {
  const a = unit('無面的訪客',{pollution:1}), b = unit('低語的肉塊')
  const d = unit('精神科醫師'), f = unit('大學教授')
  const p = player([a,b],22,1), q = player([d,f],23)
  p.hand.push('揭露真相')
  const e = new Encounter([p,q],[a,b])
  e.pair([[a,d],[b,f]])
  e.compensate(d)
  e.play(0,'揭露真相',a)
  e.pass(1)
  e.pass(0)
  e.resolveNext()
  e.finish()
  expect([p.sin,q.sin,d.pollution,f.pollution]).toEqual([21,19,2,1])
  expect(p.field).toEqual([b])
})

test('非交鋒效果污染上限', () => {
  const c = unit('報社記者',{pollution:1})
  const p = player([c])
  expect(pollute(p,c,3)).toBe(1)
  expect(p.sin).toBe(29)
  expect(p.field).toHaveLength(0)
})
