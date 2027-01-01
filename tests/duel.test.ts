import {test,expect} from 'vitest'
import {Duel,starter,tideDeck} from '../src/duel'

test('動畫分段後雙方各從頂部抽一張，與連續執行一致',()=>{
  const d=new Duel(()=>.42,'亞瑟',starter)
  const ref=new Duel(()=>.42,'亞瑟',starter)
  d.stepTurns=true
  const top=d.game.seats.map(p=>p.deck[0])
  d.next()
  for(const seat of [1,0]){
    expect(d.game.phase).toBe('清醒')
    d.continueTurn()
    expect(d.game.actor).toBe(seat)
    expect(d.game.seats[seat].hand.at(-1)).toBe(top[seat])
    expect(d.game.seats[seat].deck).toHaveLength(34)
    d.continueTurn()
  }
  ref.next()
  expect(d.game.history).toEqual(ref.game.history)
  expect(d.game.seats).toEqual(ref.game.seats)
})

test.each([{deck:starter,id:'原版'},{deck:tideDeck,id:'深潮'}])('單人操作循環可到達終局 $id',({deck})=>{
  const seen=new Set<string>()
  for(let i=1;i<=100;i++){
    let seed=i
    const d=new Duel(()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),'亞瑟',deck)
    const g=d.game,p=d.human
    for(let step=0;step<250&&g.winner===null;step++){
      seen.add(g.stage??g.phase)
      if(g.phase==='活動'&&!d.declaring&&i%5){
        const index=p.hand.findIndex(n=>d.canPlay(n))
        if(index>=0){d.hand(index);continue}
      }
      if(d.declaring) for(const c of p.field) if(!c.fresh&&!c.tapped)d.choose(c)
      if(g.stage==='pairing'){
        for(const c of p.field) if(!c.tapped&&d.focus)d.choose(c)
      }
      if(g.stage==='compensation'&&i%2){
        d.choose([...d.blocks.values()].find(c=>c.type==='人物')!)
        continue
      }
      if(g.stage==='reaction'){
        d.hand(p.hand.findIndex(n=>d.canPlay(n)))
        d.choose(d.targets[0])
        continue
      }
      if(g.phase==='結束') for(let j=0;j<p.hand.length-7;j++) d.hand(j)
      d.next()
    }
    expect(g.phase).toBe('終局')
  }
  expect([...seen]).toEqual(expect.arrayContaining(['pairing','compensation','reaction','結束']))
})


