import { expect, test } from 'vitest'
import cards from '../src/data/cards.json'
import { Match, type Settings } from '../src/engine/match'
import { lose } from '../src/engine/state'

test('完整對局：代償歸零後不開反應、不觸發結束或低語',()=>{
  const c=setup()
  c.decks=[deck(['狂熱信徒']),deck(['報社記者'])]
  c.whispers=[...c.whispers,{name:'測試低語',effect:([p])=>lose(p,29)}]
  let ends=0
  c.hooks={end:[()=>ends++]}
  const m=new Match(c)
  for (const name of ['狂熱信徒','報社記者']) {
    start(m)
    m.play(name)
    m.declare([])
    end(m)
  }
  start(m)
  const a=m.seats[0].field[0], d=m.seats[1].field[0]
  m.declare([a])
  m.pair([[a,d]])
  m.compensate(d)
  expect([m.winner,m.phase,m.priority,ends,m.awakening]).toEqual([0,'終局',null,2,2])
  expect(()=>m.pass(0)).toThrow()
  expect(()=>m.finish()).toThrow()
})

test('100 組可重現洗牌對局：雙方出牌、進攻、安定直到終局',()=>{
  for (let seed=1;seed<=100;seed++) {
    let state=seed
    const c=setup()
    c.order='shuffle'
    c.first='random'
    c.random=()=> {
      state=(Math.imul(state,1664525)+1013904223)>>>0
      return state/4294967296
    }
    const m=new Match(c)
    while (m.winner===null && m.turn<=20) {
      start(m)
      const s=m.actor, t=s===0?1:0
      const p=m.seats[s], q=m.seats[t]
      const available=cards.find(x=>x.cost<=p.cognition && p.hand.includes(x.name))
      if (available && p.field.length<5) m.play(available.name)
      const attackers=p.field.filter(x=>!x.fresh && !x.tapped)
      const blockers=q.field.filter(x=>!x.tapped)
      m.declare(attackers)
      if (attackers.length) {
        m.pair(attackers.slice(0,blockers.length).map((a,i)=>[a,blockers[i]]))
        m.compensate()
        m.pass(s)
        m.pass(t)
      }
      end(m)
    }
    expect(m.phase,'seed '+seed).toBe('終局')
    for (const p of m.seats) {
      expect(p.hand.length+p.deck.length+p.field.length+p.asylum.length).toBe(40)
    }
  }
})

function deck(top: string[] = []) {
  const pool = [...cards.map(c=>c.name),'拒絕理解','揭露真相','測試事件','測試儀式']
    .flatMap(name=>[name,name,name])
  for (const name of top) {
    const i = pool.indexOf(name)
    if (i<0) throw Error('測試牌序不合法')
    pool.splice(i,1)
  }
  return [...top,...pool].slice(0,40)
}

function setup(): Settings {
  return {
    first:0, order:'fixed', contacts:['亞瑟','伊萊亞斯'], decks:[deck(),deck()],
    extra:[
      {name:'測試事件',type:'事件',cost:0,sinCost:1},
      {name:'測試儀式',type:'儀式',cost:0,complete:([,p])=>lose(p,1)},
    ],
    whispers:[{name:'沉默',effect:()=>{}}],
    rules:{secondCognition:0,extraCognition:'uncapped',reflection:'declare',
      god:'combined',emptyDraw:3,recycle:true,redraw:false},
  }
}
function start(m: Match) {
  m.wake()
  m.draw()
}
function end(m: Match) {
  m.finish()
  if (m.winner !== null) return
  const n = Math.max(0,m.seats[m.actor].hand.length-7)
  m.end(Array.from({length:n},(_,i)=>i))
  m.whisper()
}
function idle(m: Match) {
  start(m)
  m.declare([])
  end(m)
}

test.each([0,1] as const)('完整對局：座位 %i 先攻，交鋒致勝後停止低語', first=>{
  const c = setup()
  const plays = ['狂熱信徒','低語的肉塊','無面的訪客','無面的訪客']
  c.first = first
  c.decks[first] = deck(plays)
  const m = new Match(c)
  const p = m.seats[first]
  expect(m.seats.map(x=>[x.hand.length,x.deck.length,x.sin])).toEqual([[5,35,30],[5,35,30]])
  for (let turn=1;turn<=9;turn++) {
    expect(m.turn).toBe(turn)
    if (turn%2===0) { idle(m); continue }
    start(m)
    expect(p.limit).toBe((turn+1)/2)
    if (turn===1) expect(p.hand.length).toBe(5)
    const attackers = [...p.field]
    if (turn<9) {
      m.play(plays[(turn-1)/2])
      expect(()=>m.declare([p.field.at(-1)!])).toThrow()
    }
    m.declare(attackers)
    if (attackers.length) {
      m.pair([])
      m.compensate()
      m.pass(first)
      m.pass(first===0?1:0)
    }
    end(m)
  }
  expect(m.phase).toBe('終局')
  expect(m.winner).toBe(first)
  expect(p.sin).toBe(28)
  expect(m.seats[1-first].sin).toBe(0)
  expect(m.awakening).toBe(8)
  expect(m.history.filter(e=>e.phase==='低語')).toHaveLength(8)
  expect(()=>m.end()).toThrow()
  expect(()=>m.whisper()).toThrow()
})

test('完整對局：雙方保留至第 20 回合，甦醒同批平手',()=>{
  const m = new Match(setup())
  for (let t=1;t<=20;t++) {
    expect(m.turn).toBe(t)
    idle(m)
    if (t===12) expect(m.seats.map(p=>p.sin)).toEqual([26,26])
    if (t===19) expect(m.seats.map(p=>p.sin)).toEqual([1,2])
  }
  expect(m.winner).toBe('draw')
  expect(m.awakening).toBe(19)
  expect(m.seats.map(p=>[p.limit,p.hand.length,p.sin])).toEqual([[8,7,0],[8,7,0]])
  expect(m.seats.map(p=>p.asylum.length)).toEqual([7,8])
})

test('完整對局：交替反應、代償、污染、低語使後攻獲勝',()=>{
  const c = setup()
  c.decks = [deck(['狂熱信徒','揭露真相']),deck(['測試事件','報社記者','拒絕理解'])]
  c.whispers = [...c.whispers,...c.whispers,{name:'測試低語',effect:([p])=>lose(p,30)}]
  const m = new Match(c)
  const [a,b] = m.seats
  start(m)
  expect(m.peek(0)).toBe('沉默')
  expect(m.peek(1)).toBeUndefined()
  m.play('狂熱信徒')
  m.declare([])
  end(m)
  start(m)
  expect(b.hand.length).toBe(6)
  m.play('測試事件')
  m.play('報社記者')
  expect(b.cognition).toBe(1)
  m.declare([])
  end(m)
  start(m)
  expect(m.peek(0)).toBe('測試低語')
  const x=a.field[0], y=b.field[0]
  m.declare([x])
  m.pair([[x,y]])
  m.compensate(y)
  expect(m.priority).toBe(0)
  m.react(0,'揭露真相',x)
  m.react(1,'拒絕理解',y)
  m.pass(0)
  m.pass(1)
  expect(m.resolve().card).toBe('拒絕理解')
  m.resolve()
  m.finish()
  expect([a.sin,b.sin,x.pollution,y.pollution,b.cognition]).toEqual([29,28,1,1,0])
  m.end()
  m.whisper()
  expect(m.winner).toBe(1)
  expect(m.turn).toBe(3)
  expect(m.awakening).toBe(2)
})

test('驗牌、洗牌、換牌與階段限制',()=>{
  const c = setup()
  c.decks[0].pop()
  expect(()=>new Match(c)).toThrow('40')
  c.decks[0] = Array(40).fill('報社記者')
  expect(()=>new Match(c)).toThrow('同名')
  c.decks[0] = deck()
  c.order='shuffle'
  c.random=()=>0.75
  c.first='random'
  c.rules.redraw=true
  const m = new Match(c)
  expect(m.actor).toBe(1)
  expect(m.seats[0].hand).not.toEqual(c.decks[0].slice(0,5))
  m.redraw(0,[1,4])
  const p=m.seats[0]
  expect([...p.hand,...p.deck].sort()).toEqual([...c.decks[0]].sort())
  expect(()=>m.redraw(0,[])).toThrow()
  expect(()=>m.draw()).toThrow()
  start(m)
  expect(()=>m.play('無面的訪客')).toThrow()
  expect(()=>m.whisper()).toThrow()
})

test('儀式、首次支付、回合末效果、清理與棄牌驗證',()=>{
  const c = setup()
  c.first=1
  c.decks[1]=deck(['測試事件','測試事件','測試儀式'])
  const order:string[]=[]
  c.hooks={start:[()=>order.push('start')],end:[()=>order.push('end')],cleanup:[()=>order.push('cleanup')]}
  const m=new Match(c)
  start(m)
  m.play('測試事件')
  m.play('測試事件')
  expect(m.seats[1].cognition).toBe(2)
  m.play('測試儀式')
  m.ritual(0)
  expect(m.seats[0].sin).toBe(29)
  m.declare([])
  m.finish()
  expect(order).toEqual(['start','end','cleanup'])
  expect(()=>m.end([0])).toThrow()
  m.end()
  m.whisper()
  expect(m.actor).toBe(0)
})

