import {test, expect} from 'vitest'
import {Duel,starter,tideDeck,balancedTide,validDeck} from '../src/duel'
import {readProfile} from '../src/profiles'
import {strategies} from '../src/strategy'

test('舊牌組保留且新版只追加一次',()=>{
  const slots=[{name:'深潮密儀 0.5',deck:tideDeck}]
  const profile=readProfile(JSON.stringify({slots}),null)
  expect(profile.slots[0]).toEqual(slots[0])
  expect(profile.slots[1].name).not.toBe(slots[0].name)
  expect(profile.slots[1].deck).toEqual(balancedTide)
  expect(validDeck(balancedTide)).toBe(true)
  expect(readProfile(JSON.stringify(profile),null)).toEqual(profile)
})

test('九種配對交換先攻都能終局且後攻只在第 2、6 回合收到補償',()=>{
  for(const first of [0,1] as const) for(const a of strategies) for(const b of strategies){
    const game=new Duel(()=>0.42,'亞瑟',starter,{opponent:balancedTide,first},[a,b]).game
    expect(game.phase).toBe('終局')
    expect(game.history.filter(h=>h.action.startsWith('後攻補償')).map(h=>[h.turn,h.seat]))
      .toEqual([[2,1-first],[6,1-first]])
  }
})
