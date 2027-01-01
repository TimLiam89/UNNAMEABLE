import {faces,reverse} from '../data/madness'
import type {Unit} from '../engine/state'
import type {ReactNode} from 'react'
import './madness.css'

export function MadArt({base}:{base:string}){
  const i=faces.findIndex(f=>f.base===base)
  return <div className="art mad-portrait" aria-hidden="true"><div style={{
    backgroundImage:'url(./madness.png)',backgroundSize:'500% 200%',
    backgroundPosition:(i%5)*25+'% '+Math.floor(i/5)*100+'%'
  }}/></div>
}
export function FaceGuide({base,open=false}:{base:string,open?:boolean}){
  const f=reverse.get(base)
  if(!f)return null
  return <details className="face-guide" open={open}>
    <summary>{base} → {f.name}</summary>
    <div><MadArt base={base}/><div>◆ {f.attack}　◇ {f.defense}　○ {f.mind}<br/>{f.text}</div></div>
  </details>
}
export type Turnover={card:Unit,owner:string}
export function Breakdown({event,front,done}:{event:Turnover,front:ReactNode,done:()=>void}){
  const f=reverse.get(event.card.original!)!
  return <div className="breakdown" role="dialog" aria-label="精神崩潰">
    <div className="inscription">{event.owner}　✧　精神崩潰</div>
    <div className="turnover">
      <div>{front}<b>{f.base}</b><span>污染已達心智上限</span></div>
      <div><MadArt base={f.base}/><b>{f.name}</b><strong>◆ {f.attack}　◇ {f.defense}　○ 0/{f.mind}</strong>
        <span>{f.text}</span></div>
    </div>
    <button autoFocus onClick={done}>繼續</button>
  </div>
}
