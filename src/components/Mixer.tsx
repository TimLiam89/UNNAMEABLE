import {useState} from 'react'
import {sound} from '../audio'

export function Mixer({inline=false}:{inline?:boolean}){
  const [prefs,update]=useState(sound.settings)
  const [open,toggle]=useState(false)
  function set(value:Partial<typeof prefs>){
    sound.set(value)
    update(sound.settings)
  }
  return <div className={inline?'inline-mix':'mixer'} onKeyDown={e=>{if(e.key==='Escape')toggle(false)}}>
    {!inline&&<button aria-expanded={open} aria-label="聲音設定" onClick={()=>{sound.start(); toggle(!open)}}>
      {prefs.muted?'靜音':'♫'}<span> 聲音</span>
    </button>}
    {(inline||open)&&<div className="mix-panel">
      <b>聲音設定</b>
      {(['music','fx'] as const).map(k=><label key={k}>
        {k==='music'?'背景音樂':'遊戲音效'}　{prefs[k]}%
        <input type="range" min="0" max="100" value={prefs[k]}
          onChange={e=>set({[k]:Number(e.target.value)})}/>
      </label>)}
      <button aria-pressed={prefs.muted} onClick={()=>set({muted:!prefs.muted})}>
        {prefs.muted?'恢復聲音':'全部靜音'}
      </button>
      <button disabled={prefs.muted||!prefs.fx} onClick={()=>sound.cue('whisper')}>試聽低語</button>
      <p>首次操作後開始播放</p>
    </div>}
  </div>
}
