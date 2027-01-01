import {expect,test} from 'vitest'
import {turnSounds} from '../src/audio'

test('打出手牌、代償和反應只在實際使用時播放',()=>{
  const history=['打出 報社記者','不代償','代償 報社記者','座位 1 打出 拒絕理解','結算 拒絕理解']
  expect(turnSounds(history.map(action=>({action,phase:'交鋒',awakening:2})),2))
    .toEqual(['card','taint','card'])
})

test('低語每張播放一次，古神僅於 4、8、12 跨階時發聲',()=>{
  const whisper=(awakening:number)=>({action:'低語 寂靜',phase:'低語',awakening})
  for(const start of [2,6,10]){
    expect(turnSounds([whisper(start+1),whisper(start+2)],start))
      .toEqual(['whisper','whisper','awaken'])
  }
  expect(turnSounds([whisper(16)],15)).toEqual(['whisper'])
  expect(turnSounds([whisper(11)],11)).toEqual(['whisper'])
})
