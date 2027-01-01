import {expect,test} from 'vitest'
import {Duel,covenant,inquiry} from '../src/duel'
import {turnSounds} from '../src/audio'
import {spellMap} from '../src/data/tides'

function setup(){
  const d=new Duel(()=>.34,'亞瑟',covenant,undefined,undefined,inquiry)
  d.human.hand=['血潮祭典','血潮祭典','凝視深淵']
  d.human.cognition=8
  d.bot.hand=[]
  return d
}
test.each([5,6,7])('血潮祭典對手 %i 枚線索，判定倒數及音效',clues=>{
  const {game:g,human:p,bot:q}=setup()
  p.clues=12
  q.clues=clues
  g.play('血潮祭典')
  expect(p.cognition).toBe(6)
  expect(p.supports[0].delay).toBe(clues>=6?1:2)
  expect(turnSounds(g.history,0).filter(x=>x==='blood')).toHaveLength(clues>=6?1:0)
  expect(spellMap.get('血潮祭典')!.delay).toBe(2)
})
test('不追溯舊祭典、不影響其他儀式，下次清醒結算 4 SIN 並取得儀式勝利',()=>{
  const {game:g,human:p,bot:q}=setup()
  q.clues=5
  g.play('血潮祭典')
  q.clues++
  g.play('血潮祭典')
  g.play('凝視深淵')
  expect(p.supports.map(c=>c.delay)).toEqual([2,1,2])
  p.rituals=2
  for(let i=0;i<2;i++){
    g.declare([]);g.finish();g.end([]);g.whisper()
    if(!i){g.wake();g.draw()}
  }
  const before=q.sin
  g.wake()
  expect([q.sin,g.winner,g.victory]).toEqual([before-4,0,'禁忌儀式'])
  expect(turnSounds(g.history,0).filter(x=>x==='blood')).toHaveLength(1)
})
test('電腦座位以玩家線索為準，認知不足不觸發',()=>{
  const {game:g,human:p,bot:q}=setup()
  g.declare([]);g.finish();g.end([]);g.whisper();g.wake();g.draw()
  q.hand=['血潮祭典']
  p.clues=6
  q.cognition=1
  expect(()=>g.play('血潮祭典')).toThrow()
  expect(turnSounds(g.history,0)).not.toContain('blood')
  q.cognition=2
  g.play('血潮祭典')
  expect(q.supports[0]).toMatchObject({delay:1,accelerated:true})
  expect(g.history.find(h=>h.action.startsWith('血潮加速'))?.seat).toBe(1)
})
