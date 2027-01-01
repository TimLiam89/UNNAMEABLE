import {expect,test} from 'vitest'
import {Duel,starter,validDeck} from '../src/duel'

test('牌組驗證拒絕錯誤張數、未知卡名和第四張同名牌',()=>{
  expect(validDeck(starter)).toBe(true)
  expect(validDeck(starter.slice(1))).toBe(false)
  expect(validDeck([...starter.slice(1),'未知'])).toBe(false)
  expect(validDeck([...starter.slice(1),'深潛者'])).toBe(false)
})

test('使用自訂牌組與伊萊亞斯開局，不改動電腦牌組',()=>{
  const custom=[...starter.slice(1),'血之契約']
  expect(validDeck(custom)).toBe(true)
  const d=new Duel(()=>.999,'伊萊亞斯',custom)
  expect(d.game.peek(0)).toBeUndefined()
  expect([...d.human.hand,...d.human.deck].sort()).toEqual([...custom].sort())
  expect([...d.bot.hand,...d.bot.deck].sort()).toEqual([...starter].sort())
  expect(new Duel().game.peek(0)).toBeTruthy()
})

